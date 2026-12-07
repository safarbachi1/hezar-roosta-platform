<?php

namespace App\Modules\Projects\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProjectReport extends Model
{
    protected $fillable = [
        'project_id',
        'milestone_id',
        'submitted_by',
        'report_type',
        'summary',
        'physical_progress',
        'financial_spent',
        'gps_lat',
        'gps_lng',
        'attachments',
        'inspection_status',
        'inspector_id',
        'inspector_notes',
        'inspected_at',
        'client_uuid',
        'record_version',
        'recorded_at',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'physical_progress' => 'float',
            'financial_spent' => 'integer',
            'gps_lat' => 'float',
            'gps_lng' => 'float',
            'attachments' => 'array',
            'inspected_at' => 'datetime',
            'recorded_at' => 'datetime',
            'record_version' => 'integer',
            'is_demo' => 'boolean',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function milestone(): BelongsTo
    {
        return $this->belongsTo(ProjectMilestone::class, 'milestone_id');
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function inspector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'inspector_id');
    }
}
