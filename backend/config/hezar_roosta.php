<?php

return [
    'ai_service' => [
        'url' => rtrim(env('AI_SERVICE_URL', 'http://localhost:8001/ai/v1'), '/'),
        'internal_token' => env('AI_SERVICE_INTERNAL_TOKEN', 'dev-internal-token'),
        'timeout_seconds' => (int) env('AI_SERVICE_TIMEOUT', 8),
    ],

    'governance' => [
        // OD-02: Projects above 5B Rial require Holding approval after Company CEO/PM submission
        'holding_budget_threshold_rial' => (int) env('GOVERNANCE_HOLDING_BUDGET_THRESHOLD_RIAL', 5000000000),
    ],

    'mfa' => [
        'driver' => env('MFA_OTP_DRIVER', 'log'),
        'required_roles' => array_filter(explode(',', env('MFA_REQUIRED_ROLES', 'holding_admin,holding_exec,company_ceo,supervisor'))),
        'challenge_ttl_minutes' => 10,
    ],

    'sla' => [
        // OD-03: Ticket & Complaint SLA deadlines
        'urgent_hours' => (int) env('SLA_URGENT_HOURS', 24),
        'normal_hours' => (int) env('SLA_NORMAL_HOURS', 72),
        'suggestion_hours' => (int) env('SLA_SUGGESTION_HOURS', 168),
    ],

    'upload' => [
        'max_bytes' => 10 * 1024 * 1024, // 10 MB
        'allowed_extensions' => ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
        'allowed_mimes' => ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    ],
];
