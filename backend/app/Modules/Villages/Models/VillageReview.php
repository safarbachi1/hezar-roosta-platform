<?php

namespace App\Modules\Villages\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class VillageReview extends Model
{
    protected $fillable = [
        'village_id',
        'user_id',
        'reviewer_role',
        'rating',
        'comment',
        'recommendation',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'rating' => 'integer',
            'is_demo' => 'boolean',
        ];
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
