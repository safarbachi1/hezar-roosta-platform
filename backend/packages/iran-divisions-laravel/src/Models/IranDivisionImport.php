<?php

namespace IranGeo\LaravelDivisions\Models;

use Illuminate\Database\Eloquent\Model;

class IranDivisionImport extends Model
{
    protected $table = 'iran_division_imports';

    protected $fillable = [
        'source_year',
        'source_version',
        'source_url',
        'source_sha256',
        'total_rows',
        'type_counts',
        'status',
        'imported_at',
        'last_error',
    ];

    protected $casts = [
        'source_year' => 'integer',
        'total_rows' => 'integer',
        'type_counts' => 'array',
        'imported_at' => 'datetime',
    ];
}
