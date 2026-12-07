<?php

namespace App\Modules\Support\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class NotificationItem extends Model
{
    protected $table = 'notifications';

    protected $fillable = [
        'user_id',
        'type',
        'title',
        'body',
        'entity_type',
        'entity_id',
        'sla_deadline',
        'assignee_id',
        'status',
        'read_at',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'sla_deadline' => 'datetime',
            'read_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
