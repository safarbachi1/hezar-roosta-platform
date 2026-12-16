<?php

namespace App\Modules\Villages\Models;

use App\Models\User;
use App\Modules\IAM\Models\County;
use App\Modules\IAM\Models\Organization;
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
        'workflow_stage',
        'assigned_kamarbasteh_id',
        'target_company_id',
        'nominated_by',
        'general_human_score',
        'general_ai_score',
        'special_human_score',
        'special_ai_score',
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
            'general_human_score' => 'float',
            'general_ai_score' => 'float',
            'special_human_score' => 'float',
            'special_ai_score' => 'float',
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

    public function assignedKamarbasteh(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_kamarbasteh_id');
    }

    public function targetCompany(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'target_company_id');
    }

    public function profiles(): HasMany
    {
        return $this->hasMany(VillageProfile::class);
    }

    public function elements(): HasMany
    {
        return $this->hasMany(VillageElement::class);
    }
}
