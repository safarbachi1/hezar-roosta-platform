<?php

namespace App\Modules\Effectiveness\Models;

use App\Models\User;
use App\Modules\Projects\Models\Project;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class EffectivenessBaseline extends Model
{
    protected $fillable = [
        'project_id',
        'baseline_income_rial',
        'baseline_jobs',
        'baseline_output_qty',
        'output_unit',
        'baseline_notes',
        'recorded_by',
        'recorded_at',
        'data_source',
        'measurement_unit',
        'classification',
        'validation_status',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'baseline_income_rial' => 'integer',
            'baseline_jobs' => 'integer',
            'baseline_output_qty' => 'float',
            'recorded_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }
}
