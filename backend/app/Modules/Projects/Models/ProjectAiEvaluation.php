<?php

namespace App\Modules\Projects\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProjectAiEvaluation extends Model
{
    protected $fillable = [
        'project_id',
        'version',
        'score',
        'confidence',
        'suitability_breakdown',
        'strengths',
        'weaknesses',
        'risks',
        'recommendations',
        'sources',
        'uncertainty_warning',
        'requested_by',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'version' => 'integer',
            'score' => 'float',
            'confidence' => 'float',
            'suitability_breakdown' => 'array',
            'strengths' => 'array',
            'weaknesses' => 'array',
            'risks' => 'array',
            'recommendations' => 'array',
            'sources' => 'array',
            'is_demo' => 'boolean',
        ];
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }
}
