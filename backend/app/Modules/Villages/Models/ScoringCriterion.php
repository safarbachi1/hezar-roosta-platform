<?php

namespace App\Modules\Villages\Models;

use Illuminate\Database\Eloquent\Model;

class ScoringCriterion extends Model
{
    protected $table = 'scoring_criteria';

    protected $fillable = [
        'key',
        'label',
        'weight_pct',
        'formula_type',
        'formula_params',
        'is_active',
        'updated_by',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'weight_pct' => 'float',
            'formula_params' => 'array',
            'is_active' => 'boolean',
            'is_demo' => 'boolean',
        ];
    }
}
