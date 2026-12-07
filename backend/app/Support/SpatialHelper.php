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
}
