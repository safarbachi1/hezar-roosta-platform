<?php

namespace App\Modules\Support\Models;

use App\Models\User;
use App\Modules\IAM\Models\Organization;
use App\Modules\IAM\Models\Province;
use App\Modules\Projects\Models\Project;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Ticket extends Model
{
    protected $fillable = [
        'ticket_code',
        'created_by',
        'company_id',
        'province_id',
        'project_id',
        'assignee_id',
        'category',
        'priority',
        'subject',
        'description',
        'status',
        'sla_deadline',
        'first_response_at',
        'resolved_at',
        'is_demo',
    ];

    protected function casts(): array
    {
        return [
            'sla_deadline' => 'datetime',
            'first_response_at' => 'datetime',
            'resolved_at' => 'datetime',
            'is_demo' => 'boolean',
        ];
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assignee_id');
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Organization::class, 'company_id');
    }

    public function province(): BelongsTo
    {
        return $this->belongsTo(Province::class);
    }

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(TicketMessage::class)->orderBy('id');
    }
}
