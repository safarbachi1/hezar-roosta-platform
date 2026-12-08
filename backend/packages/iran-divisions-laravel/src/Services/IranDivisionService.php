<?php

namespace IranGeo\LaravelDivisions\Services;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use IranGeo\LaravelDivisions\Models\IranDivision;
use IranGeo\LaravelDivisions\Support\PersianNormalizer;

class IranDivisionService
{
    public function provinces(?int $year = null): Collection
    {
        $year = $this->year($year);

        return $this->remember($year, 'provinces', fn () => $this->query($year)
            ->where('division_type', 1)
            ->withCount('children')
            ->orderBy('name')
            ->get());
    }

    public function children(
        int $parentId,
        ?array $types = null,
        int $perPage = 100,
        ?int $page = null,
        ?int $year = null
    ): LengthAwarePaginator {
        $year = $this->year($year);
        $types = $types === null ? null : array_values(array_unique(array_map('intval', $types)));
        $perPage = max(1, min(1000, $perPage));
        $page = max(1, $page ?? 1);

        $key = 'children:' . $parentId . ':' . implode(',', $types ?? []) . ':' . $perPage . ':' . $page;

        return $this->remember($year, $key, function () use ($year, $parentId, $types, $perPage, $page) {
            $query = $this->query($year)->where('parent_id', $parentId);

            if ($types !== null && $types !== []) {
                $query->whereIn('division_type', $types);
            }

            return $query->withCount('children')
                ->orderBy('name')
                ->paginate($perPage, ['*'], 'page', $page);
        });
    }

    public function search(
        string $term,
        ?array $types = null,
        ?int $parentId = null,
        int $limit = 20,
        ?int $year = null
    ): Collection {
        $year = $this->year($year);
        $normalized = PersianNormalizer::normalize($term);
        if ($normalized === '') {
            return collect();
        }
        $types = $types === null ? null : array_values(array_unique(array_map('intval', $types)));
        $limit = max(1, min(100, $limit));

        $key = 'search:' . md5(json_encode([$normalized, $types, $parentId, $limit], JSON_UNESCAPED_UNICODE));

        return $this->remember($year, $key, function () use ($year, $normalized, $types, $parentId, $limit) {
            $pattern = '%' . $normalized . '%';
            $query = $this->query($year)->where(function (Builder $builder) use ($pattern) {
                $builder->where('normalized_name', 'like', $pattern)
                    ->orWhereIn('id', DB::table('iran_division_aliases')
                        ->select('division_id')
                        ->where('normalized_alias', 'like', $pattern));
            });

            if ($types !== null && $types !== []) {
                $query->whereIn('division_type', $types);
            }

            if ($parentId !== null) {
                $query->where('parent_id', $parentId);
            }

            return $query->withCount('children')
                ->orderByRaw('CASE WHEN normalized_name = ? THEN 0 ELSE 1 END', [$normalized])
                ->orderBy('name')
                ->limit($limit)
                ->get();
        });
    }

    public function find(int $id, ?int $year = null): IranDivision
    {
        return $this->query($this->year($year))->withCount('children')->findOrFail($id);
    }

    public function path(int $id, ?int $year = null): Collection
    {
        $year = $this->year($year);

        return $this->remember($year, 'path:' . $id, function () use ($id, $year) {
            $current = $this->query($year)->withCount('children')->findOrFail($id);
            $path = collect();
            $visited = [];

            while ($current !== null && !in_array($current->id, $visited, true) && count($visited) < 16) {
                $visited[] = $current->id;
                $path->prepend($current);
                $current = $current->parent_id
                    ? $this->query($year)->withCount('children')->find($current->parent_id)
                    : null;
            }

            return $path->values();
        });
    }

    public function descendants(int $id, ?array $types = null, int $limit = 5000, ?int $year = null): Collection
    {
        $year = $this->year($year);
        $this->find($id, $year);

        $limit = max(1, min(10000, $limit));
        $frontier = [$id];
        $all = collect();

        while ($frontier !== [] && $all->count() < $limit) {
            $remaining = $limit - $all->count();

            $children = $this->query($year)
                ->whereIn('parent_id', $frontier)
                ->withCount('children')
                ->orderBy('id')
                ->limit($remaining)
                ->get();

            if ($children->isEmpty()) {
                break;
            }

            $all = $all->concat($children);
            $frontier = $children->pluck('id')->all();
        }

        if ($types !== null && $types !== []) {
            $all = $all->whereIn('division_type', $types);
        }

        return $all->values();
    }

    public function cities(?int $year = null): Collection
    {
        $year = $this->year($year);

        return $this->remember($year, 'cities', fn () => $this->query($year)
            ->where('division_type', 5)
            ->withCount('children')
            ->orderBy('name')
            ->get());
    }

    public function villages(int $ruralDistrictId, int $perPage = 100, ?int $page = null, ?int $year = null): LengthAwarePaginator
    {
        return $this->children($ruralDistrictId, [6], $perPage, $page, $year);
    }

    public function urbanZones(int $cityId, int $perPage = 100, ?int $page = null, ?int $year = null): LengthAwarePaginator
    {
        return $this->children($cityId, [7], $perPage, $page, $year);
    }

    public function counts(?int $year = null): array
    {
        $year = $this->year($year);

        return $this->query($year)
            ->selectRaw('division_type, COUNT(*) AS total')
            ->groupBy('division_type')
            ->orderBy('division_type')
            ->pluck('total', 'division_type')
            ->map(fn ($value) => (int) $value)
            ->all();
    }

    private function query(int $year): Builder
    {
        return IranDivision::query()
            ->where('source_year', $year)
            ->where('is_active', true);
    }

    private function year(?int $year): int
    {
        return $year ?? (int) config('iran-divisions.default_year', 1404);
    }

    private function remember(int $year, string $key, callable $callback): mixed
    {
        $version = Cache::get('iran-divisions:cache-version:' . $year, '1');
        $cacheKey = 'iran-divisions:' . $year . ':' . $version . ':' . md5($key);
        $ttl = max(0, (int) config('iran-divisions.cache_ttl', 3600));

        return $ttl === 0
            ? $callback()
            : Cache::remember($cacheKey, $ttl, $callback);
    }
}
