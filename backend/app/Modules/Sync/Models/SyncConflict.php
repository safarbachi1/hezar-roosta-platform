<?php

namespace App\Modules\Sync\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SyncConflict extends Model
{
    protected $fillable = [
        'user_id',
        'client_uuid',
        'entity_type',
        'entity_id',
        'expected_version',
        'actual_version',
        'client_payload',
        'server_snapshot',
        'status',
        'resolved_by',
        'resolved_at',
        'resolution_notes',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'expected_version' => 'integer',
            'actual_version' => 'integer',
            'client_payload' => 'array',
            'server_snapshot' => 'array',
            'resolved_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function resolver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
