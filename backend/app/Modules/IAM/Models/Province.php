<?php

namespace App\Modules\IAM\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Province extends Model
{
    protected $fillable = [
        'name',
        'code',
        'center_lat',
        'center_lng',
        'geojson',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'center_lat' => 'float',
            'center_lng' => 'float',
            'is_demo' => 'boolean',
        ];
    }

    public function counties(): HasMany
    {
        return $this->hasMany(County::class);
    }
}
