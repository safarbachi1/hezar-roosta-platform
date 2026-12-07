<?php

namespace App\Modules\Support\Models;

use App\Models\User;
use App\Modules\IAM\Models\Organization;
use App\Modules\Projects\Models\Project;
use App\Modules\Villages\Models\Village;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class InternalMessage extends Model
{
    protected $fillable = [
        'sender_id',
        'recipient_id',
        'organization_id',
        'target_role',
        'village_id',
        'project_id',
        'parent_id',
        'subject',
        'body',
        'priority',
        'is_broadcast',
        'read_at',
        'is_demo',
    ];

    protected $casts = [
        'is_broadcast' => 'boolean',
        'read_at' => 'datetime',
        'is_demo' => 'boolean',
    ];

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }

    public function recipient(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recipient_id');
    }

    public function organization(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'organization_id');
    }

    public function village(): BelongsTo
    {
        return $this->belongsTo(Village::class, 'village_id');
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class, 'project_id');
    }
}
