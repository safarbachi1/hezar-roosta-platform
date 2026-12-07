<?php

namespace App\Modules\Effectiveness\Models;

use App\Models\User;
use App\Modules\Projects\Models\Project;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EffectivenessEvaluation extends Model
{
    protected $fillable = [
        'project_id',
        'outputs_summary',
        'income_before',
        'income_after',
        'jobs_created',
        'continuity_months',
        'continuity_score',
        'external_dependency_pct',
        'stakeholder_feedback_score',
        'self_reliance_verdict',
        'evaluated_by',
        'evaluated_at',
        'notes',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'income_before' => 'integer',
            'income_after' => 'integer',
            'jobs_created' => 'integer',
            'continuity_months' => 'integer',
            'continuity_score' => 'float',
            'external_dependency_pct' => 'float',
            'stakeholder_feedback_score' => 'float',
            'evaluated_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function evaluator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'evaluated_by');
    }
}
