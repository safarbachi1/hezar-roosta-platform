<?php

namespace IranGeo\LaravelDivisions\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IranDivisionAlias extends Model
{
    protected $table = 'iran_division_aliases';

    protected $fillable = [
        'division_id',
        'alias',
        'normalized_alias',
        'source',
    ];

    public function division(): BelongsTo
    {
        return $this->belongsTo(IranDivision::class, 'division_id');
    }
}
