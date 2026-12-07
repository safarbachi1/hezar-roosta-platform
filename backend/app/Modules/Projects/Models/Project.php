<?php

namespace App\Modules\Projects\Models;

use App\Models\User;
use App\Modules\Effectiveness\Models\EffectivenessBaseline;
use App\Modules\Effectiveness\Models\EffectivenessEvaluation;
use App\Modules\IAM\Models\Organization;
use App\Modules\Villages\Models\Village;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Project extends Model
{
    protected $fillable = [
        'company_id',
        'village_id',
        'sector',
        'code',
        'title',
        'objectives',
        'budget_rial',
        'spent_rial',
        'start_date',
        'end_date',
        'manager_id',
        'executor_id',
        'supervisor_id',
        'status',
        'progress_pct',
        'requires_holding_approval',
        'record_version',
        'classification',
        'data_source',
        'recorded_at',
        'recorded_by',
        'measurement_unit',
        'geo_scope',
        'validation_status',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'budget_rial' => 'integer',
            'spent_rial' => 'integer',
            'progress_pct' => 'float',
            'requires_holding_approval' => 'boolean',
            'record_version' => 'integer',
            'start_date' => 'date',
            'end_date' => 'date',
            'recorded_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'company_id');
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }

    public function manager(): BelongsTo
    {
        return $this->belongsTo(User::class, 'manager_id');
    }

    public function executor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'executor_id');
    }

    public function supervisor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'supervisor_id');
    }

    public function milestones(): HasMany
    {
        return $this->hasMany(ProjectMilestone::class);
    }

    public function reports(): HasMany
    {
        return $this->hasMany(ProjectReport::class);
    }

    public function discrepancies(): HasMany
    {
        return $this->hasMany(ProjectDiscrepancy::class);
    }

    public function aiEvaluations(): HasMany
    {
        return $this->hasMany(ProjectAiEvaluation::class)->orderByDesc('version');
    }

    public function statusHistories(): HasMany
    {
        return $this->hasMany(ProjectStatusHistory::class)->orderByDesc('id');
    }

    public function effectivenessBaseline(): HasOne
    {
        return $this->hasOne(EffectivenessBaseline::class);
    }

    public function effectivenessEvaluations(): HasMany
    {
        return $this->hasMany(EffectivenessEvaluation::class)->orderByDesc('evaluated_at');
    }
}
