<?php

$envOrigins = array_filter(array_map('trim', explode(',', (string) env('CORS_ALLOWED_ORIGINS', ''))));

$defaultOrigins = [
    'https://hezar-roosta-platform.vercel.app',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
];

return [
    'paths' => ['api/*', 'sanctum/csrf-cookie', 'up'],

    'allowed_methods' => ['*'],

    'allowed_origins' => array_values(array_unique(array_merge($defaultOrigins, $envOrigins))),

    'allowed_origins_patterns' => [
        '/^https:\/\/hezar-roosta-platform(-[a-z0-9-]+)?\.vercel\.app$/',
    ],

    'allowed_headers' => ['*'],

    'exposed_headers' => ['Content-Disposition'],

    'max_age' => 86400,

    'supports_credentials' => false,
];
