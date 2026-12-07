<?php

namespace App\Modules\Projects\Models;

use Illuminate\Database\Eloquent\Model;

class UploadedFile extends Model
{
    protected $fillable = [
        'uuid',
        'uploaded_by',
        'entity_type',
        'entity_id',
        'original_name',
        'stored_path',
        'disk',
        'mime_type',
        'extension',
        'size_bytes',
        'sha256',
        'classification',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'size_bytes' => 'integer',
            'is_demo' => 'boolean',
        ];
    }
}
