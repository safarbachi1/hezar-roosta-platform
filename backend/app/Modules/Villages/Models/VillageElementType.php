<?php

namespace App\Modules\Villages\Models;

use App\Modules\IAM\Models\Organization;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class VillageElementType extends Model
{
    protected $fillable = [
        'organization_id',
        'sector',
        'key',
        'title',
        'unit_label',
        'fields_schema',
        'is_active',
        'created_by',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'fields_schema' => 'array',
            'is_active' => 'boolean',
            'is_demo' => 'boolean',
        ];
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class);
    }

    public function elements(): HasMany
    {
        return $this->hasMany(VillageElement::class, 'element_type_id');
    }
}
