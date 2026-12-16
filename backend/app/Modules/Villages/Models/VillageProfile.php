<?php

namespace App\Modules\Villages\Models;

use App\Models\User;
use App\Modules\IAM\Models\Organization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VillageProfile extends Model
{
    protected $fillable = [
        'village_id',
        'organization_id',
        'profile_type',
        'filled_by',
        'village_expert_name',
        'village_expert_role',
        'indicator_scores',
        'details_json',
        'human_total_score',
        'ai_total_score',
        'ai_summary',
        'status',
        'reviewed_by',
        'review_note',
        'submitted_at',
        'reviewed_at',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'indicator_scores' => 'array',
            'details_json' => 'array',
            'human_total_score' => 'float',
            'ai_total_score' => 'float',
            'submitted_at' => 'datetime',
            'reviewed_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function filler(): BelongsTo
    {
        return $this->belongsTo(User::class, 'filled_by');
    }

    public function reviewer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }
}
