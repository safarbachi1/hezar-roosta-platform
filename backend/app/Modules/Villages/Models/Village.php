<?php

namespace App\Modules\Villages\Models;

use App\Modules\IAM\Models\County;
use App\Modules\IAM\Models\Province;
use App\Modules\Projects\Models\Project;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Village extends Model
{
    protected $fillable = [
        'province_id',
        'county_id',
        'name',
        'code',
        'lat',
        'lng',
        'geojson',
        'population',
        'active_workforce',
        'water_status',
        'water_score',
        'infrastructure_score',
        'agriculture_capacity',
        'livestock_capacity',
        'fisheries_capacity',
        'tourism_capacity',
        'market_access',
        'social_readiness',
        'environmental_limits',
        'composite_score',
        'selection_status',
        'primary_sector',
        'data_source',
        'recorded_at',
        'recorded_by',
        'measurement_unit',
        'geo_scope',
        'classification',
        'validation_status',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'lat' => 'float',
            'lng' => 'float',
            'water_score' => 'float',
            'infrastructure_score' => 'float',
            'agriculture_capacity' => 'float',
            'livestock_capacity' => 'float',
            'fisheries_capacity' => 'float',
            'tourism_capacity' => 'float',
            'market_access' => 'float',
            'social_readiness' => 'float',
            'composite_score' => 'float',
            'environmental_limits' => 'array',
            'recorded_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function province(): BelongsTo
    {
        return $this->belongsTo(Province::class);
    }

    public function county(): BelongsTo
    {
        return $this->belongsTo(County::class);
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(VillageReview::class);
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }
}
