<?php

namespace App\Modules\Investments\Models;

use App\Models\User;
use App\Modules\IAM\Models\Organization;
use App\Modules\Projects\Models\Project;
use App\Modules\Villages\Models\Village;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class InvestmentOpportunity extends Model
{
    protected $fillable = [
        'village_id',
        'organization_id',
        'project_id',
        'code',
        'title',
        'sector',
        'summary',
        'description',
        'required_capital',
        'min_investment',
        'raised_capital',
        'expected_roi_pct',
        'payback_months',
        'risk_level',
        'ai_generated',
        'ai_confidence_score',
        'ai_analysis_json',
        'cover_image_url',
        'gallery_json',
        'status',
        'is_featured',
        'published_at',
        'created_by',
        'approved_by',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'required_capital' => 'integer',
            'min_investment' => 'integer',
            'raised_capital' => 'integer',
            'expected_roi_pct' => 'float',
            'payback_months' => 'integer',
            'ai_generated' => 'boolean',
            'ai_confidence_score' => 'float',
            'ai_analysis_json' => 'array',
            'gallery_json' => 'array',
            'is_featured' => 'boolean',
            'published_at' => 'datetime',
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

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function inquiries(): HasMany
    {
        return $this->hasMany(InvestmentInquiry::class, 'opportunity_id');
    }
}
