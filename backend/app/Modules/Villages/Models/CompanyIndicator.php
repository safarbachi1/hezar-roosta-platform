<?php

namespace App\Modules\Villages\Models;

use App\Modules\IAM\Models\Organization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CompanyIndicator extends Model
{
    protected $fillable = [
        'organization_id',
        'sector',
        'stage',
        'code',
        'title',
        'description',
        'max_score',
        'unit',
        'is_required',
        'is_active',
        'sort_order',
        'created_by',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'max_score' => 'float',
            'is_required' => 'boolean',
            'is_active' => 'boolean',
            'is_demo' => 'boolean',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }
}
