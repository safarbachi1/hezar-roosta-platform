<?php

namespace App\Modules\PublicPortal\Models;

use App\Modules\IAM\Models\Organization;
use App\Modules\Projects\Models\Project;
use App\Modules\Villages\Models\Village;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PublicFeedback extends Model
{
    protected $table = 'public_feedbacks';

    protected $fillable = [
        'tracking_code',
        'village_id',
        'project_id',
        'category',
        'message',
        'reporter_name',
        'reporter_contact',
        'status',
        'assigned_company_id',
        'public_response',
        'internal_notes',
        'ai_analysis_json',
        'is_demo',
    ];

    protected $hidden = [
        'reporter_name',
        'reporter_contact',
        'internal_notes',
    ];

    protected function casts(): array
    {
        return [
            'ai_analysis_json' => 'array',
            'is_demo' => 'boolean',
        ];
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function assignedCompany(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'assigned_company_id');
    }
}
