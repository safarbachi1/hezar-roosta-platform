<?php

namespace App\Modules\Projects\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProjectMilestone extends Model
{
    protected $fillable = [
        'project_id',
        'title',
        'description',
        'weight_pct',
        'target_date',
        'completed_at',
        'status',
        'progress_pct',
        'record_version',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'weight_pct' => 'float',
            'progress_pct' => 'float',
            'record_version' => 'integer',
            'target_date' => 'date',
            'completed_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }
}
