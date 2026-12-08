<?php

namespace IranGeo\LaravelDivisions\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class IranDivision extends Model
{
    protected $table = 'iran_divisions';

    protected $fillable = [
        'source_year',
        'source_id',
        'parent_source_id',
        'parent_id',
        'name',
        'normalized_name',
        'code',
        'division_type',
        'is_active',
    ];

    protected $casts = [
        'source_year' => 'integer',
        'source_id' => 'integer',
        'parent_source_id' => 'integer',
        'parent_id' => 'integer',
        'division_type' => 'integer',
        'is_active' => 'boolean',
    ];

    public function parent(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(self::class, 'parent_id')->orderBy('name');
    }

    public function aliases(): HasMany
    {
        return $this->hasMany(IranDivisionAlias::class, 'division_id');
    }

    public function scopeForYear(Builder $query, ?int $year = null): Builder
    {
        return $query->where('source_year', $year ?? (int) config('iran-divisions.default_year', 1404));
    }

    public function scopeOfType(Builder $query, int|array $types): Builder
    {
        return is_array($types)
            ? $query->whereIn('division_type', $types)
            : $query->where('division_type', $types);
    }
}
