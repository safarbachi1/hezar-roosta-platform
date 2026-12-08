<?php

namespace IranGeo\LaravelDivisions\Services;

use Generator;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use IranGeo\LaravelDivisions\Models\IranDivisionImport;
use IranGeo\LaravelDivisions\Support\PersianNormalizer;
use RuntimeException;
use Throwable;

class IranDivisionImporter
{
    public function sourceUrl(int $year): string
    {
        return str_replace(
            '{year}',
            (string) $year,
            (string) config('iran-divisions.source_url_template')
        );
    }

    public function downloadSource(int $year, bool $refresh = false): string
    {
        $relativeDirectory = trim((string) config('iran-divisions.download_directory', 'iran-divisions'), '/');
        $directory = storage_path('app/' . $relativeDirectory . '/' . $year);
        $path = $directory . DIRECTORY_SEPARATOR . 'iran.csv';

        if (File::exists($path) && !$refresh) {
            return $path;
        }

        File::ensureDirectoryExists($directory);

        $url = $this->sourceUrl($year);
        $response = Http::retry(3, 1000)->timeout(180)->get($url);

        if (!$response->successful()) {
            throw new RuntimeException("دریافت فایل تقسیمات از منبع ناموفق بود. HTTP " . $response->status());
        }

        $body = $response->body();
        if ($body === '' || !str_contains(substr($body, 0, 1000), 'Id')) {
            throw new RuntimeException('فایل دریافت‌شده خالی یا فاقد سرستون CSV مورد انتظار است.');
        }

        File::put($path, $body);

        return $path;
    }

    /**
     * Validate first, then import in repeatable chunks. Re-running is safe:
     * rows are upserted by (source_year, source_id), not duplicated.
     */
    public function importCsv(string $file, int $year, ?string $sourceUrl = null, bool $dryRun = false): array
    {
        if (!is_file($file) || !is_readable($file)) {
            throw new RuntimeException("فایل CSV قابل خواندن نیست: {$file}");
        }

        $typeCounts = [];
        $totalRows = 0;

        foreach ($this->rows($file) as $row) {
            $totalRows++;
            $typeCounts[$row['division_type']] = ($typeCounts[$row['division_type']] ?? 0) + 1;
        }

        ksort($typeCounts);
        $typeCounts = array_map('intval', $typeCounts);

        if ($totalRows === 0) {
            throw new RuntimeException('هیچ رکوردی در فایل CSV پیدا نشد.');
        }

        $this->validateExpectedCounts($year, $typeCounts);

        $result = [
            'year' => $year,
            'rows' => $totalRows,
            'type_counts' => $typeCounts,
            'sha256' => hash_file('sha256', $file),
            'file' => $file,
            'dry_run' => $dryRun,
        ];

        if ($dryRun) {
            return $result;
        }

        $import = IranDivisionImport::query()->updateOrCreate(
            ['source_year' => $year],
            [
                'source_version' => config('iran-divisions.source_version', '3.0.0'),
                'source_url' => $sourceUrl,
                'source_sha256' => $result['sha256'],
                'total_rows' => $totalRows,
                'type_counts' => $typeCounts,
                'status' => 'processing',
                'last_error' => null,
            ]
        );

        try {
            $now = now();
            $chunkSize = max(100, (int) config('iran-divisions.chunk_size', 500));
            $chunk = [];

            foreach ($this->rows($file) as $row) {
                $chunk[] = [
                    'source_year' => $year,
                    'source_id' => $row['source_id'],
                    'parent_source_id' => $row['parent_source_id'],
                    'parent_id' => null,
                    'name' => $row['name'],
                    'normalized_name' => $row['normalized_name'],
                    'code' => $row['code'],
                    'division_type' => $row['division_type'],
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];

                if (count($chunk) >= $chunkSize) {
                    $this->upsertDivisions($chunk);
                    $chunk = [];
                }
            }

            if ($chunk !== []) {
                $this->upsertDivisions($chunk);
            }

            // Resolve internal parent_id values only after every source row exists.
            $sourceToInternal = DB::table('iran_divisions')
                ->where('source_year', $year)
                ->pluck('id', 'source_id')
                ->all();

            $parentUpdates = [];

            foreach ($this->rows($file) as $row) {
                $parentId = null;

                if ($row['parent_source_id'] !== null) {
                    $parentId = $sourceToInternal[$row['parent_source_id']] ?? null;

                    if ($parentId === null) {
                        throw new RuntimeException(
                            "والد رکورد {$row['source_id']} در فایل پیدا نشد: {$row['parent_source_id']}"
                        );
                    }
                }

                $parentUpdates[] = [
                    'source_year' => $year,
                    'source_id' => $row['source_id'],
                    'parent_id' => $parentId,
                    'updated_at' => now(),
                ];

                if (count($parentUpdates) >= $chunkSize) {
                    $this->upsertParents($parentUpdates);
                    $parentUpdates = [];
                }
            }

            if ($parentUpdates !== []) {
                $this->upsertParents($parentUpdates);
            }

            $import->update([
                'status' => 'completed',
                'imported_at' => now(),
                'last_error' => null,
            ]);

            Cache::forever(
                'iran-divisions:cache-version:' . $year,
                (string) Str::uuid()
            );

            return $result;
        } catch (Throwable $exception) {
            $import->update([
                'status' => 'failed',
                'last_error' => substr($exception->getMessage(), 0, 60000),
            ]);

            throw $exception;
        }
    }

    private function upsertDivisions(array $rows): void
    {
        DB::table('iran_divisions')->upsert(
            $rows,
            ['source_year', 'source_id'],
            [
                'parent_source_id',
                'name',
                'normalized_name',
                'code',
                'division_type',
                'is_active',
                'updated_at',
            ]
        );
    }

    private function upsertParents(array $rows): void
    {
        if (DB::connection()->getDriverName() === 'sqlite') {
            DB::transaction(function () use ($rows) {
                $pdo = DB::connection()->getPdo();
                $stmt = $pdo->prepare('UPDATE iran_divisions SET parent_id = ?, updated_at = ? WHERE source_year = ? AND source_id = ?');
                foreach ($rows as $row) {
                    $stmt->execute([
                        $row['parent_id'],
                        (string) $row['updated_at'],
                        $row['source_year'],
                        $row['source_id'],
                    ]);
                }
            });
            return;
        }

        DB::table('iran_divisions')->upsert(
            $rows,
            ['source_year', 'source_id'],
            ['parent_id', 'updated_at']
        );
    }

    private function validateExpectedCounts(int $year, array $actual): void
    {
        $expected = config('iran-divisions.expected_counts.' . $year);

        if (!is_array($expected)) {
            return;
        }

        $differences = [];

        foreach ($expected as $type => $count) {
            $found = (int) ($actual[$type] ?? 0);
            if ($found !== (int) $count) {
                $differences[] = "نوع {$type}: انتظار {$count}، دریافت {$found}";
            }
        }

        if ($differences !== []) {
            throw new RuntimeException(
                "تعداد رکوردهای فایل با آمار ثبت‌شده نسخه {$year} مطابقت ندارد. " . implode('؛ ', $differences)
            );
        }
    }

    /**
     * Stream the CSV; the complete 100k+ dataset is never loaded into memory.
     */
    private function rows(string $file): Generator
    {
        $handle = fopen($file, 'rb');

        if ($handle === false) {
            throw new RuntimeException("باز کردن فایل ناموفق بود: {$file}");
        }

        try {
            $headers = fgetcsv($handle, 0, ',', '"', '');

            if (!is_array($headers)) {
                throw new RuntimeException('سرستون CSV قابل خواندن نیست.');
            }

            $headers[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $headers[0]);
            $indexes = [];

            foreach ($headers as $index => $header) {
                $indexes[strtolower(trim((string) $header))] = $index;
            }

            $required = ['id', 'parentcountrydivisionid', 'name', 'code', 'divisiontype'];
            foreach ($required as $column) {
                if (!array_key_exists($column, $indexes)) {
                    throw new RuntimeException("ستون ضروری {$column} در CSV وجود ندارد.");
                }
            }

            while (($record = fgetcsv($handle, 0, ',', '"', '')) !== false) {
                if ($record === [null] || (count($record) === 1 && trim((string) $record[0]) === '')) {
                    continue;
                }

                $get = static function (string $column) use ($record, $indexes): string {
                    return trim((string) ($record[$indexes[$column]] ?? ''));
                };

                $sourceId = filter_var($get('id'), FILTER_VALIDATE_INT);
                $type = filter_var($get('divisiontype'), FILTER_VALIDATE_INT);
                $name = $get('name');

                if ($sourceId === false || $sourceId === null || $name === '' || $type === false || $type === null || $type < 0 || $type > 7) {
                    throw new RuntimeException('یک ردیف CSV دارای شناسه، نام یا نوع نامعتبر است.');
                }

                $parentRaw = $get('parentcountrydivisionid');
                $parentSourceId = $parentRaw === ''
                    ? null
                    : filter_var($parentRaw, FILTER_VALIDATE_INT);

                if ($parentRaw !== '' && ($parentSourceId === false || $parentSourceId === null)) {
                    throw new RuntimeException("شناسه والد رکورد {$sourceId} نامعتبر است.");
                }

                $code = $get('code');

                yield [
                    'source_id' => (int) $sourceId,
                    'parent_source_id' => $parentSourceId === null ? null : (int) $parentSourceId,
                    'name' => $name,
                    'normalized_name' => PersianNormalizer::normalize($name),
                    'code' => $code === '' ? null : $code,
                    'division_type' => (int) $type,
                ];
            }
        } finally {
            fclose($handle);
        }
    }
}
