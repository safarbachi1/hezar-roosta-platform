<?php

namespace App\Modules\Reporting\Models;

use App\Models\User;
use App\Modules\Projects\Models\Project;
use App\Modules\Villages\Models\Village;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SavedDocument extends Model
{
    protected $fillable = [
        'title',
        'doc_type',
        'format',
        'village_id',
        'project_id',
        'created_by',
        'author_name',
        'metadata_json',
        'content_html',
    ];

    protected $casts = [
        'metadata_json' => 'array',
    ];

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
