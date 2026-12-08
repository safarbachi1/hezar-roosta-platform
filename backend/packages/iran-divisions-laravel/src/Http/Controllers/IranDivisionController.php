<?php

namespace IranGeo\LaravelDivisions\Http\Controllers;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Routing\Controller;
use IranGeo\LaravelDivisions\Models\IranDivisionImport;
use IranGeo\LaravelDivisions\Resources\IranDivisionResource;
use IranGeo\LaravelDivisions\Services\IranDivisionService;
use Symfony\Component\HttpKernel\Exception\UnprocessableEntityHttpException;

class IranDivisionController extends Controller
{
    public function __construct(private readonly IranDivisionService $divisions)
    {
    }

    public function provinces(Request $request)
    {
        $year = $this->year($request);

        return IranDivisionResource::collection($this->divisions->provinces($year));
    }

    public function search(Request $request)
    {
        $validated = $request->validate([
            'q' => ['required', 'string', 'min:1', 'max:120'],
            'type' => ['nullable', 'integer', 'between:0,7'],
            'parent_id' => ['nullable', 'integer', 'min:1'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:100'],
            'year' => ['nullable', 'integer', 'min:1390', 'max:1500'],
        ]);

        $types = isset($validated['type']) ? [(int) $validated['type']] : null;
        $results = $this->divisions->search(
            $validated['q'],
            $types,
            isset($validated['parent_id']) ? (int) $validated['parent_id'] : null,
            (int) ($validated['limit'] ?? 20),
            $this->year($request)
        );

        return IranDivisionResource::collection($results)->additional([
            'meta' => ['count' => $results->count()],
        ]);
    }

    public function show(Request $request, int $id)
    {
        return new IranDivisionResource($this->divisions->find($id, $this->year($request)));
    }

    public function children(Request $request, int $id)
    {
        $year = $this->year($request);
        $this->divisions->find($id, $year);
        $types = $this->parseTypes($request->query('types'));

        return IranDivisionResource::collection(
            $this->divisions->children(
                $id,
                $types,
                (int) $request->query('per_page', 100),
                (int) $request->query('page', 1),
                $year
            )
        );
    }

    public function path(Request $request, int $id)
    {
        return IranDivisionResource::collection(
            $this->divisions->path($id, $this->year($request))
        );
    }

    public function descendants(Request $request, int $id)
    {
        $types = $this->parseTypes($request->query('types'));
        $limit = (int) $request->query('limit', 5000);

        if ($limit < 1 || $limit > 10000) {
            throw new UnprocessableEntityHttpException('limit باید بین ۱ تا ۱۰۰۰۰ باشد.');
        }

        $results = $this->divisions->descendants(
            $id,
            $types,
            $limit,
            $this->year($request)
        );

        return IranDivisionResource::collection($results)->additional([
            'meta' => [
                'count' => $results->count(),
                'limit' => $limit,
                'note' => 'برای جلوگیری از پاسخ بسیار حجیم، سقف خروجی اعمال می‌شود.',
            ],
        ]);
    }

    public function meta(Request $request): JsonResponse
    {
        $year = $this->year($request);
        $import = IranDivisionImport::query()->where('source_year', $year)->first();

        return response()->json([
            'data' => [
                'source' => 'Hameds/IranCountryDivisions',
                'source_year' => $year,
                'source_version' => $import?->source_version ?? config('iran-divisions.source_version'),
                'source_url' => $import?->source_url,
                'status' => $import?->status ?? 'not_imported',
                'total' => $import?->total_rows ?? 0,
                'type_counts' => $this->divisions->counts($year),
                'imported_at' => $import?->imported_at?->toISOString(),
                'sha256' => $import?->source_sha256,
            ],
        ]);
    }

    private function year(Request $request): int
    {
        $year = (int) $request->query('year', config('iran-divisions.default_year', 1404));
        if ($year < 1390 || $year > 1500) {
            throw new UnprocessableEntityHttpException('سال داده معتبر نیست.');
        }
        return $year;
    }

    private function parseTypes(mixed $value): ?array
    {
        if ($value === null || $value === '') {
            return null;
        }

        $parts = explode(',', (string) $value);
        foreach ($parts as $part) {
            if ($part === '' || !ctype_digit($part)) {
                throw new UnprocessableEntityHttpException('پارامتر types باید فهرستی از اعداد ۰ تا ۷ باشد.');
            }
        }
        $types = array_map('intval', $parts);

        foreach ($types as $type) {
            if ($type < 0 || $type > 7) {
                throw new UnprocessableEntityHttpException('پارامتر types فقط مقادیر ۰ تا ۷ را می‌پذیرد.');
            }
        }

        return array_values(array_unique($types));
    }
}
