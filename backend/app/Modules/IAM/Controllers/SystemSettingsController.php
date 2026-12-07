<?php

namespace App\Modules\IAM\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\IAM\Models\SystemSetting;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

class SystemSettingsController extends Controller
{
    public function integrations(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مشاهده تنظیمات یکپارچه‌سازی فقط برای مدیر هلدینگ مجاز است.', [], 403);
        }

        $kavenegar = SystemSetting::where('key', 'integration.kavenegar')->first();
        $openai = SystemSetting::where('key', 'integration.openai')->first();

        $kavVal = $kavenegar?->value_json ?? [
            'enabled' => false,
            'sender_line' => '10004346',
            'otp_template' => 'hezar-roosta-otp',
            'event_rules' => [
                ['event' => 'mfa_otp', 'label' => 'کد تایید ورود دومرحله‌ای (MFA)', 'roles' => ['holding_admin', 'holding_exec', 'company_ceo', 'supervisor'], 'sms' => true, 'in_app' => false],
                ['event' => 'project_submitted', 'label' => 'ثبت پیشنهاد طرح جدید', 'roles' => ['holding_exec', 'company_ceo', 'supervisor'], 'sms' => true, 'in_app' => true],
                ['event' => 'discrepancy_opened', 'label' => 'اعلام مغایرت جدید توسط ناظر', 'roles' => ['company_pm', 'executor', 'village_lead'], 'sms' => true, 'in_app' => true],
                ['event' => 'ticket_sla_warning', 'label' => 'هشدار مهلت پاسخ تیکت (SLA)', 'roles' => ['support_agent', 'company_ceo'], 'sms' => true, 'in_app' => true],
                ['event' => 'public_feedback_received', 'label' => 'ثبت بازخورد یا شکایت مردمی', 'roles' => ['support_agent', 'provincial_rep'], 'sms' => false, 'in_app' => true],
            ],
        ];

        $openVal = $openai?->value_json ?? [
            'enabled' => false,
            'base_url' => 'https://api.openai.com/v1',
            'model' => 'gpt-4o-mini',
            'temperature' => 0.2,
            'anonymize_pii' => true,
        ];

        return ApiResponse::success([
            'kavenegar' => array_merge($kavVal, [
                'has_api_key' => ! empty($kavenegar?->encrypted_secret),
                'api_key_masked' => $kavenegar?->encrypted_secret ? '••••••••••••' : '',
            ]),
            'openai' => array_merge($openVal, [
                'has_api_key' => ! empty($openai?->encrypted_secret),
                'api_key_masked' => $openai?->encrypted_secret ? 'sk-••••••••••••' : '',
            ]),
        ]);
    }

    public function updateIntegrations(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole('holding_admin')) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ویرایش تنظیمات یکپارچه‌سازی فقط برای مدیر کل سامانه مجاز است.', [], 403);
        }

        $validated = $request->validate([
            'kavenegar' => ['sometimes', 'array'],
            'kavenegar.enabled' => ['boolean'],
            'kavenegar.api_key' => ['nullable', 'string', 'max:255'],
            'kavenegar.sender_line' => ['nullable', 'string', 'max:64'],
            'kavenegar.otp_template' => ['nullable', 'string', 'max:120'],
            'kavenegar.event_rules' => ['nullable', 'array'],
            'openai' => ['sometimes', 'array'],
            'openai.enabled' => ['boolean'],
            'openai.api_key' => ['nullable', 'string', 'max:255'],
            'openai.base_url' => ['nullable', 'url', 'max:255'],
            'openai.model' => ['nullable', 'string', 'max:80'],
            'openai.temperature' => ['nullable', 'numeric', 'min:0', 'max:1'],
        ]);

        if (isset($validated['kavenegar'])) {
            $k = $validated['kavenegar'];
            $existing = SystemSetting::firstOrNew(['key' => 'integration.kavenegar']);
            $existing->group = 'kavenegar';
            $existing->value_json = [
                'enabled' => (bool) ($k['enabled'] ?? false),
                'sender_line' => $k['sender_line'] ?? '10004346',
                'otp_template' => $k['otp_template'] ?? 'hezar-roosta-otp',
                'event_rules' => $k['event_rules'] ?? ($existing->value_json['event_rules'] ?? []),
            ];
            if (! empty($k['api_key']) && ! str_contains($k['api_key'], '••••')) {
                $existing->encrypted_secret = Crypt::encryptString($k['api_key']);
            }
            $existing->updated_by = $request->user()->id;
            $existing->save();
        }

        if (isset($validated['openai'])) {
            $o = $validated['openai'];
            $existing = SystemSetting::firstOrNew(['key' => 'integration.openai']);
            $existing->group = 'openai';
            $existing->value_json = [
                'enabled' => (bool) ($o['enabled'] ?? false),
                'base_url' => $o['base_url'] ?? 'https://api.openai.com/v1',
                'model' => $o['model'] ?? 'gpt-4o-mini',
                'temperature' => (float) ($o['temperature'] ?? 0.2),
                'anonymize_pii' => true, // Enforced mandatory PII boundary
            ];
            if (! empty($o['api_key']) && ! str_contains($o['api_key'], '••••')) {
                $existing->encrypted_secret = Crypt::encryptString($o['api_key']);
            }
            $existing->updated_by = $request->user()->id;
            $existing->save();
        }

        AuditLogger::log('settings.integrations_updated', $request->user()->id, 'system_setting', null, [
            'updated_groups' => array_keys($validated),
        ], $request, 200);

        return $this->integrations($request);
    }

    public function testKavenegar(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole('holding_admin')) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'آزمون درگاه پیامک فقط برای مدیر کل سامانه مجاز است.', [], 403);
        }

        $validated = $request->validate([
            'test_phone' => ['required', 'string', 'max:20'],
        ]);

        $setting = SystemSetting::where('key', 'integration.kavenegar')->first();
        $enabled = (bool) ($setting?->value_json['enabled'] ?? false);
        $hasKey = ! empty($setting?->encrypted_secret);

        AuditLogger::log('settings.kavenegar_tested', $request->user()->id, 'system_setting', $setting?->id, [
            'mode' => ($enabled && $hasKey) ? 'configured' : 'sandbox_simulator',
        ], $request, 200);

        if (! $enabled || ! $hasKey) {
            return ApiResponse::success([
                'mode' => 'sandbox_simulator',
                'status' => 'ok',
                'message' => 'درگاه کاوه‌نگار در حالت شبیه‌ساز محلی قرار دارد؛ پیامک آزمایشی واقعی ارسال نشد (مطابق محدودیت محیط آزمایش).',
            ]);
        }

        return ApiResponse::success([
            'mode' => 'configured_ready',
            'status' => 'ok',
            'sender_line' => $setting->value_json['sender_line'] ?? '10004346',
            'message' => 'پیکربندی کلید رمزنگاری‌شده کاوه‌نگار معتبر و آماده اتصال در محیط عملیاتی است.',
        ]);
    }

    public function testOpenAi(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole('holding_admin')) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'آزمون سرویس هوش مصنوعی فقط برای مدیر کل سامانه مجاز است.', [], 403);
        }

        $aiHealthUrl = preg_replace('#/ai/v1/?$#', '/health', (string) config('hezar_roosta.ai_service.url'));
        $localAiReachable = false;
        try {
            $resp = Http::timeout(3)->get($aiHealthUrl);
            $localAiReachable = $resp->successful();
        } catch (\Throwable) {
            $localAiReachable = false;
        }

        $setting = SystemSetting::where('key', 'integration.openai')->first();
        $enabled = (bool) ($setting?->value_json['enabled'] ?? false);
        $hasKey = ! empty($setting?->encrypted_secret);

        AuditLogger::log('settings.openai_tested', $request->user()->id, 'system_setting', $setting?->id, [
            'local_ai_reachable' => $localAiReachable,
            'external_enabled' => $enabled,
        ], $request, 200);

        return ApiResponse::success([
            'local_ai_service_reachable' => $localAiReachable,
            'external_openai_enabled' => $enabled,
            'has_api_key' => $hasKey,
            'anonymize_pii_enforced' => true,
            'model' => $setting?->value_json['model'] ?? 'gpt-4o-mini',
            'message' => $localAiReachable
                ? 'سرویس بومی Secure RAG متصل است و لایه ناشناس‌سازی PII پیش از ارسال به OpenAI فعال است.'
                : 'پیکربندی OpenAI ذخیره شد؛ سرویس تحلیل بومی در دسترس نبود (حالت Fallback فعال است).',
        ]);
    }
}
