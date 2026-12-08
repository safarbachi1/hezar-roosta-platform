<?php

namespace IranGeo\LaravelDivisions\Console\Commands;

use Illuminate\Console\Command;
use IranGeo\LaravelDivisions\Services\IranDivisionImporter;
use Throwable;

class ImportIranDivisionsCommand extends Command
{
    protected $signature = 'iran-divisions:import
        {--year=1404 : سال شمسی داده}
        {--file= : مسیر فایل CSV محلی؛ در صورت خالی بودن از GitHub دریافت می‌شود}
        {--refresh : دریافت دوباره فایل حتی اگر نسخه محلی موجود باشد}
        {--dry-run : فقط اعتبارسنجی فایل، بدون نوشتن در دیتابیس}';

    protected $description = 'دریافت، اعتبارسنجی و واردسازی تقسیمات کشوری ایران';

    public function handle(IranDivisionImporter $importer): int
    {
        $year = (int) $this->option('year');

        try {
            $file = $this->option('file');

            if (!$file) {
                $this->components->info("بررسی فایل داده سال {$year}...");
                $file = $importer->downloadSource($year, (bool) $this->option('refresh'));
            }

            $this->components->info('اعتبارسنجی CSV...');
            $result = $importer->importCsv(
                $file,
                $year,
                $importer->sourceUrl($year),
                (bool) $this->option('dry-run')
            );

            $this->newLine();
            $this->table(
                ['شاخص', 'مقدار'],
                [
                    ['سال داده', $result['year']],
                    ['تعداد کل رکوردها', number_format($result['rows'])],
                    ['SHA-256', $result['sha256']],
                    ['حالت اجرا', $result['dry_run'] ? 'فقط اعتبارسنجی' : 'واردسازی انجام شد'],
                ]
            );

            $typeRows = [];
            foreach ($result['type_counts'] as $type => $count) {
                $label = config("iran-divisions.types.{$type}", "نوع {$type}");
                $typeRows[] = [$type, $label, number_format($count)];
            }
            $this->table(['کد نوع', 'نوع تقسیمات', 'تعداد'], $typeRows);

            if ($result['dry_run']) {
                $this->components->success('فایل سالم است؛ هیچ تغییری در دیتابیس انجام نشد.');
            } else {
                $this->components->success('اطلاعات با موفقیت وارد دیتابیس شد.');
            }

            return self::SUCCESS;
        } catch (Throwable $exception) {
            $this->components->error($exception->getMessage());
            report($exception);

            return self::FAILURE;
        }
    }
}
