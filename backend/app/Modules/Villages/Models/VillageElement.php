<?php

namespace App\Modules\Villages\Models;

use App\Models\User;
use App\Modules\IAM\Models\Organization;
use App\Modules\Projects\Models\Project;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VillageElement extends Model
{
    protected $fillable = [
        'village_id',
        'element_type_id',
        'organization_id',
        'project_id',
        'introduced_by',
        'title',
        'beneficiary_name',
        'beneficiary_national_code',
        'beneficiary_phone',
        'support_type',
        'requested_amount',
        'approved_amount',
        'quantity',
        'status',
        'attributes_json',
        'notes',
        'approved_by',
        'approved_at',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'attributes_json' => 'array',
            'approved_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }

    public function elementType(): BelongsTo
    {
        return $this->belongsTo(VillageElementType::class, 'element_type_id');
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function introducer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'introduced_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
