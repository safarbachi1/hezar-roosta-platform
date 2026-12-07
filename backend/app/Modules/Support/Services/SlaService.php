<?php

namespace App\Modules\Support\Services;

use Carbon\Carbon;

class SlaService
{
    public function deadlineForPriority(string $priority, ?Carbon $from = null): Carbon
    {
        $base = ($from ?? now())->copy();
        $hours = match ($priority) {
            'urgent' => (int) config('hezar_roosta.sla.urgent_hours', 24),
            'suggestion' => (int) config('hezar_roosta.sla.suggestion_hours', 168),
            default => (int) config('hezar_roosta.sla.normal_hours', 72),
        };

        return $base->addHours($hours);
    }
}
