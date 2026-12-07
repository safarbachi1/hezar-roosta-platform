<?php

namespace App\Modules\IAM\Models;

use Illuminate\Database\Eloquent\Model;

class SystemSetting extends Model
{
    protected $fillable = [
        'group',
        'key',
        'value_json',
        'encrypted_secret',
        'updated_by',
    ];

    protected $casts = [
        'value_json' => 'array',
    ];

    protected $hidden = [
        'encrypted_secret',
    ];
}
