<?php

namespace App\Support;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class SpatialHelper
{
    public static function isPostGis(): bool
    {
        return DB::connection()->getDriverName() === 'pgsql';
    }

    public static function haversineKm(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadiusKm = 6371.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) * sin($dLat / 2)
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2))
            * sin($dLng / 2) * sin($dLng / 2);

        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return round($earthRadiusKm * $c, 3);
    }

    /**
     * Apply spatial radius filter using PostGIS ST_DWithin on pgsql,
     * or bounding-box pre-filter on SQLite/MySQL (caller can refine via Haversine).
     */
    public static function withinRadius(Builder $query, float $lat, float $lng, float $radiusKm): Builder
    {
        if (self::isPostGis()) {
            $meters = $radiusKm * 1000;
            return $query->whereRaw(
                'ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint(?, ?), 4326)::geography, ?)',
                [$lng, $lat, $meters]
            );
        }

        $latDelta = $radiusKm / 111.32;
        $lngDelta = $radiusKm / (111.32 * max(cos(deg2rad($lat)), 0.1));

        return $query
            ->whereBetween('lat', [$lat - $latDelta, $lat + $latDelta])
            ->whereBetween('lng', [$lng - $lngDelta, $lng + $lngDelta]);
    }

    public static function toPointFeature(float $lat, float $lng, array $properties = [], mixed $id = null): array
    {
        $feature = [
            'type' => 'Feature',
            'geometry' => [
                'type' => 'Point',
                'coordinates' => [$lng, $lat],
            ],
            'properties' => $properties,
        ];

        if ($id !== null) {
            $feature['id'] = $id;
        }

        return $feature;
    }

    public static function toFeatureCollection(array $features, array $extra = []): array
    {
        return array_merge([
            'type' => 'FeatureCollection',
            'features' => array_values($features),
        ], $extra);
    }

    /**
     * Build simplified regional GeoJSON polygon features for Iran provinces
     * so both Public and Management GIS maps can render interactive regional zones.
     */
    public static function buildProvinceZoneFeatures(iterable $provinces, array $statsByProvinceId): array
    {
        $polygons = [
            'IR-GIL' => [[48.55, 38.45], [50.65, 37.45], [50.45, 36.65], [49.15, 36.70], [48.50, 37.65], [48.55, 38.45]],
            'IR-FRS' => [[50.80, 31.30], [55.20, 30.80], [55.40, 27.40], [52.60, 27.15], [50.70, 29.35], [50.80, 31.30]],
            'IR-KHR' => [[56.80, 37.60], [61.20, 36.85], [60.85, 33.40], [57.30, 33.90], [56.75, 35.90], [56.80, 37.60]],
            'IR-KRM' => [[54.45, 32.00], [59.55, 31.35], [59.10, 26.90], [55.85, 27.60], [54.30, 29.85], [54.45, 32.00]],
            'IR-KHZ' => [[47.65, 32.95], [50.35, 32.35], [50.45, 29.95], [48.10, 29.95], [47.55, 31.40], [47.65, 32.95]],
            'IR-EAZ' => [[45.10, 39.40], [48.35, 39.25], [48.20, 37.05], [45.85, 36.90], [45.05, 38.10], [45.10, 39.40]],
            'IR-HRM' => [[53.05, 28.10], [58.95, 27.85], [59.05, 25.55], [54.30, 26.25], [52.95, 26.95], [53.05, 28.10]],
        ];

        $features = [];
        foreach ($provinces as $province) {
            $stats = $statsByProvinceId[$province->id] ?? [
                'villages_count' => 0,
                'projects_count' => 0,
                'avg_progress_pct' => 0,
            ];
            $ring = $polygons[$province->code] ?? null;
            if ($ring === null && $province->center_lat && $province->center_lng) {
                $lat = (float) $province->center_lat;
                $lng = (float) $province->center_lng;
                $ring = [
                    [$lng - 1.2, $lat + 0.9],
                    [$lng + 1.2, $lat + 0.9],
                    [$lng + 1.4, $lat - 0.9],
                    [$lng - 1.4, $lat - 0.9],
                    [$lng - 1.2, $lat + 0.9],
                ];
            }
            if ($ring === null) {
                continue;
            }

            $features[] = [
                'type' => 'Feature',
                'id' => 'zone-' . $province->id,
                'geometry' => [
                    'type' => 'Polygon',
                    'coordinates' => [$ring],
                ],
                'properties' => [
                    'layer' => 'province_zone',
                    'province_id' => $province->id,
                    'province_code' => $province->code,
                    'province_name' => $province->name,
                    'villages_count' => $stats['villages_count'] ?? 0,
                    'projects_count' => $stats['projects_count'] ?? 0,
                    'avg_progress_pct' => $stats['avg_progress_pct'] ?? 0,
                ],
            ];
        }

        return $features;
    }
}
