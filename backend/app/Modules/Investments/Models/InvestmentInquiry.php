<?php

namespace App\Modules\Investments\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InvestmentInquiry extends Model
{
    protected $fillable = [
        'opportunity_id',
        'user_id',
        'assigned_to',
        'tracking_code',
        'full_name',
        'phone',
        'email',
        'company_or_org',
        'estimated_budget',
        'inquiry_type',
        'question_text',
        'status',
        'admin_response',
        'internal_notes',
        'responded_at',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'estimated_budget' => 'integer',
            'responded_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function opportunity(): BelongsTo
    {
        return $this->belongsTo(InvestmentOpportunity::class, 'opportunity_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }
}
