<?php

namespace App\Support;

use App\Modules\IAM\Models\SystemSetting;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

class OpenAiClientService
{
    public function getConfig(): array
    {
        $setting = SystemSetting::where('key', 'integration.openai')->first();
        $val = $setting?->value_json ?? [];
        $apiKey = '';
        if (! empty($setting?->encrypted_secret)) {
            try {
                $apiKey = Crypt::decryptString($setting->encrypted_secret);
            } catch (\Throwable) {
                $apiKey = '';
            }
        }

        return [
            'enabled' => (bool) ($val['enabled'] ?? false),
            'api_key' => $apiKey,
            'base_url' => rtrim((string) ($val['base_url'] ?? 'https://api.openai.com/v1'), '/'),
            'model' => (string) ($val['model'] ?? 'gpt-5-mini'),
            'temperature' => (float) ($val['temperature'] ?? 0.2),
        ];
    }

    public function isLiveConfigured(): bool
    {
        $cfg = $this->getConfig();

        return $cfg['enabled'] && $cfg['api_key'] !== '' && $cfg['model'] !== 'local-secure-rag';
    }

    public function chat(string $systemPrompt, string $userPrompt, bool $jsonMode = false, int $maxTokens = 700): ?string
    {
        $cfg = $this->getConfig();
        if (! $cfg['enabled'] || $cfg['api_key'] === '' || $cfg['model'] === 'local-secure-rag') {
            return null;
        }

        $model = $cfg['model'];
        $isNewSeries = str_starts_with($model, 'gpt-5') || str_starts_with($model, 'o3') || str_starts_with($model, 'o4');

        $body = [
            'model' => $model,
            'messages' => [
                ['role' => 'system', 'content' => $systemPrompt],
                ['role' => 'user', 'content' => $userPrompt],
            ],
        ];

        if ($isNewSeries) {
            $body['max_completion_tokens'] = $maxTokens;
        } else {
            $body['max_tokens'] = $maxTokens;
            $body['temperature'] = $cfg['temperature'];
        }

        if ($jsonMode) {
            $body['response_format'] = ['type' => 'json_object'];
        }

        try {
            $http = Http::timeout(20)->withToken($cfg['api_key']);
            if (app()->isLocal()) {
                $http = $http->withoutVerifying();
            }
            $resp = $http->post($cfg['base_url'] . '/chat/completions', $body);
            if (! $resp->successful()) {
                return null;
            }
            $json = $resp->json();

            return $json['choices'][0]['message']['content'] ?? null;
        } catch (\Throwable) {
            return null;
        }
    }

    public function testConnection(): array
    {
        $cfg = $this->getConfig();
        if (! $cfg['enabled'] || $cfg['api_key'] === '') {
            return [
                'connected' => false,
                'message' => 'اتصال خارجی OpenAI غیرفعال است یا کلید API ثبت نشده است (موتور بومی فعال است).',
            ];
        }

        try {
            $http = Http::timeout(10)->withToken($cfg['api_key']);
            if (app()->isLocal()) {
                $http = $http->withoutVerifying();
            }
            $resp = $http->get($cfg['base_url'] . '/models');
            if ($resp->successful()) {
                return [
                    'connected' => true,
                    'message' => "اتصال واقعی به API با مدل {$cfg['model']} برقرار و کلید تأیید شد.",
                ];
            }

            return [
                'connected' => false,
                'message' => 'خطا در احراز هویت با OpenAI API (کد ' . $resp->status() . ').',
            ];
        } catch (\Throwable $e) {
            return [
                'connected' => false,
                'message' => 'عدم برقراری ارتباط با OpenAI API: ' . $e->getMessage(),
            ];
        }
    }
}
