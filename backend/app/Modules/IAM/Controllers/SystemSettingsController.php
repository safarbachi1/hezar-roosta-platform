<?php

namespace App\Modules\IAM\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\IAM\Models\SystemSetting;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\OpenAiClientService;
use App\Support\SmsGatewayService;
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
        $melipayamak = SystemSetting::where('key', 'integration.melipayamak')->first();
        $smsProvider = SystemSetting::where('key', 'integration.sms_provider')->first();
        $openai = SystemSetting::where('key', 'integration.openai')->first();

        $kavVal = $kavenegar?->value_json ?? [
            'enabled' => false,
            'sender_line' => '10004346',
            'otp_template' => 'hezar-roosta-otp',
            'event_rules' => [
                ['event' => 'mfa_otp', 'label' => 'کد تایید ورود دومرحله‌ای (MFA)', 'roles' => ['holding_admin', 'holding_exec', 'company_ceo', 'supervisor'], 'sms' => true, 'in_app' => false],
                ['event' => 'project_submitted', 'label' => 'ثبت پیشنهاد طرح جدید', 'roles' => ['holding_exec', 'company_ceo', 'supervisor', 'planning_deputy'], 'sms' => true, 'in_app' => true],
                ['event' => 'discrepancy_opened', 'label' => 'اعلام مغایرت جدید توسط ناظر', 'roles' => ['company_pm', 'executor', 'village_lead'], 'sms' => true, 'in_app' => true],
                ['event' => 'ticket_sla_warning', 'label' => 'هشدار مهلت پاسخ تیکت (SLA)', 'roles' => ['support_agent', 'company_ceo'], 'sms' => true, 'in_app' => true],
                ['event' => 'public_feedback_received', 'label' => 'ثبت بازخورد یا شکایت مردمی', 'roles' => ['support_agent', 'provincial_rep', 'provincial_manager'], 'sms' => false, 'in_app' => true],
            ],
        ];

        $meliVal = $melipayamak?->value_json ?? [
            'enabled' => false,
            'username' => '',
            'from_number' => '50004001',
            'body_id' => '100101',
            'pattern_mode' => true,
        ];

        $openVal = $openai?->value_json ?? [
            'enabled' => false,
            'provider' => 'openai',
            'base_url' => 'https://api.openai.com/v1',
            'model' => 'gpt-5-mini',
            'temperature' => 0.2,
            'anonymize_pii' => true,
        ];

        return ApiResponse::success([
            'sms_provider' => $smsProvider?->value_json['active'] ?? 'kavenegar',
            'kavenegar' => array_merge($kavVal, [
                'has_api_key' => ! empty($kavenegar?->encrypted_secret),
                'api_key_masked' => $kavenegar?->encrypted_secret ? '••••••••••••' : '',
            ]),
            'melipayamak' => array_merge($meliVal, [
                'sender_line' => $meliVal['sender_line'] ?? ($meliVal['from_number'] ?? '50004001'),
                'otp_body_id' => $meliVal['otp_body_id'] ?? ($meliVal['body_id'] ?? '100101'),
                'has_api_key' => ! empty($melipayamak?->encrypted_secret),
                'api_key_masked' => $melipayamak?->encrypted_secret ? '••••••••••••' : '',
            ]),
            'openai' => array_merge($openVal, [
                'has_api_key' => ! empty($openai?->encrypted_secret),
                'api_key_masked' => $openai?->encrypted_secret ? 'sk-••••••••••••' : '',
            ]),
            'available_ai_models' => [
                ['id' => 'gpt-5.2', 'provider' => 'OpenAI', 'label' => 'GPT-5.2 (پرچمدار جدید OpenAI)'],
                ['id' => 'gpt-5', 'provider' => 'OpenAI', 'label' => 'GPT-5 (تحلیل و استدلال عمیق)'],
                ['id' => 'gpt-5-mini', 'provider' => 'OpenAI', 'label' => 'GPT-5 Mini (پیشنهادی برای RAG و سرعت بالا)'],
                ['id' => 'gpt-5-nano', 'provider' => 'OpenAI', 'label' => 'GPT-5 Nano (فوق‌سریع و اقتصادی)'],
                ['id' => 'o4-mini', 'provider' => 'OpenAI', 'label' => 'o4-mini (مدل استدلال و محاسبات)'],
                ['id' => 'gpt-4.1', 'provider' => 'OpenAI', 'label' => 'GPT-4.1 (نسل قبلی)'],
                ['id' => 'gpt-4.1-mini', 'provider' => 'OpenAI', 'label' => 'GPT-4.1 Mini (نسل قبلی)'],
                ['id' => 'local-secure-rag', 'provider' => 'Local', 'label' => 'موتور بومی Secure RAG (داخلی بدون خروج داده)'],
            ],
        ]);
    }

    public function updateIntegrations(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole('holding_admin')) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ویرایش تنظیمات یکپارچه‌سازی فقط برای مدیر کل سامانه مجاز است.', [], 403);
        }

        $validated = $request->validate([
            'sms_provider' => ['sometimes', 'in:kavenegar,melipayamak'],
            'kavenegar' => ['sometimes', 'array'],
            'kavenegar.enabled' => ['boolean'],
            'kavenegar.api_key' => ['nullable', 'string', 'max:255'],
            'kavenegar.sender_line' => ['nullable', 'string', 'max:64'],
            'kavenegar.otp_template' => ['nullable', 'string', 'max:120'],
            'kavenegar.event_rules' => ['nullable', 'array'],
            'melipayamak' => ['sometimes', 'array'],
            'melipayamak.enabled' => ['boolean'],
            'melipayamak.username' => ['nullable', 'string', 'max:120'],
            'melipayamak.password' => ['nullable', 'string', 'max:255'],
            'melipayamak.api_key' => ['nullable', 'string', 'max:255'],
            'melipayamak.sender_line' => ['nullable', 'string', 'max:64'],
            'melipayamak.otp_body_id' => ['nullable', 'string', 'max:64'],
            'melipayamak.from_number' => ['nullable', 'string', 'max:64'],
            'melipayamak.body_id' => ['nullable', 'string', 'max:64'],
            'melipayamak.pattern_mode' => ['boolean'],
            'openai' => ['sometimes', 'array'],
            'openai.enabled' => ['boolean'],
            'openai.provider' => ['nullable', 'string', 'max:64'],
            'openai.api_key' => ['nullable', 'string', 'max:255'],
            'openai.base_url' => ['nullable', 'url', 'max:255'],
            'openai.model' => ['nullable', 'string', 'max:80'],
            'openai.temperature' => ['nullable', 'numeric', 'min:0', 'max:1'],
        ]);

        if (isset($validated['sms_provider'])) {
            SystemSetting::updateOrCreate(
                ['key' => 'integration.sms_provider'],
                [
                    'group' => 'sms',
                    'value_json' => ['active' => $validated['sms_provider']],
                    'updated_by' => $request->user()->id,
                ]
            );
        }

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

        if (isset($validated['melipayamak'])) {
            $m = $validated['melipayamak'];
            $existing = SystemSetting::firstOrNew(['key' => 'integration.melipayamak']);
            $existing->group = 'melipayamak';
            $existing->value_json = [
                'enabled' => (bool) ($m['enabled'] ?? false),
                'username' => $m['username'] ?? '',
                'from_number' => $m['from_number'] ?? '50004001',
                'body_id' => $m['body_id'] ?? '100101',
                'pattern_mode' => (bool) ($m['pattern_mode'] ?? true),
            ];
            if (! empty($m['api_key']) && ! str_contains($m['api_key'], '••••')) {
                $existing->encrypted_secret = Crypt::encryptString($m['api_key']);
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
                'provider' => $o['provider'] ?? 'openai',
                'base_url' => $o['base_url'] ?? 'https://api.openai.com/v1',
                'model' => $o['model'] ?? 'gpt-4.1-mini',
                'temperature' => (float) ($o['temperature'] ?? 0.2),
                'anonymize_pii' => true,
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
            'provider' => ['nullable', 'in:kavenegar,melipayamak'],
        ]);

        $provider = $validated['provider'] ?? 'kavenegar';
        $setting = SystemSetting::where('key', "integration.{$provider}")->first();
        $enabled = (bool) ($setting?->value_json['enabled'] ?? false);
        $hasKey = ! empty($setting?->encrypted_secret);

        $smsResult = app(SmsGatewayService::class)->sendSms(
            $validated['test_phone'],
            'آزمون اتصال سامانه جامع طرح هزار روستا',
            $provider
        );

        AuditLogger::log("settings.{$provider}_tested", $request->user()->id, 'system_setting', $setting?->id, [
            'mode' => $smsResult['mode'],
            'sent' => $smsResult['sent'],
        ], $request, 200);

        return ApiResponse::success([
            'mode' => $smsResult['mode'],
            'status' => $smsResult['sent'] || $smsResult['mode'] === 'sandbox_simulator' ? 'ok' : 'error',
            'message' => $smsResult['message'],
            'gateway_response' => $smsResult['gateway_response'] ?? null,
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
        $openAiStatus = app(OpenAiClientService::class)->testConnection();

        AuditLogger::log('settings.openai_tested', $request->user()->id, 'system_setting', $setting?->id, [
            'local_ai_reachable' => $localAiReachable,
            'external_enabled' => $enabled,
            'external_connected' => $openAiStatus['connected'],
        ], $request, 200);

        return ApiResponse::success([
            'local_ai_service_reachable' => $localAiReachable,
            'external_openai_enabled' => $enabled,
            'external_openai_connected' => $openAiStatus['connected'],
            'has_api_key' => $hasKey,
            'anonymize_pii_enforced' => true,
            'model' => $setting?->value_json['model'] ?? 'gpt-5-mini',
            'message' => $openAiStatus['connected']
                ? $openAiStatus['message']
                : ($localAiReachable
                    ? ($enabled ? $openAiStatus['message'] : 'سرویس بومی Secure RAG متصل است و لایه ناشناس‌سازی PII پیش از ارسال به OpenAI فعال است.')
                    : 'سرویس تحلیل بومی در دسترس نبود (حالت Fallback فعال است).'),
        ]);
    }

    public function registrationConfig(): JsonResponse
    {
        $setting = SystemSetting::where('key', 'registration.fields')->first();
        $fields = $setting?->value_json ?? [
            ['key' => 'national_id', 'label' => 'کد ملی', 'enabled' => true, 'required' => false],
            ['key' => 'email', 'label' => 'ایمیل', 'enabled' => true, 'required' => false],
            ['key' => 'education', 'label' => 'میزان تحصیلات', 'enabled' => true, 'required' => false],
            ['key' => 'location', 'label' => 'استان، شهرستان و روستا', 'enabled' => true, 'required' => false],
        ];

        return ApiResponse::success(['fields' => $fields]);
    }

    public function updateRegistrationConfig(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'تنظیم فیلدهای ثبت‌نام فقط برای مدیر سامانه مجاز است.', [], 403);
        }

        $validated = $request->validate([
            'fields' => ['required', 'array', 'min:1'],
            'fields.*.key' => ['required', 'string', 'max:64'],
            'fields.*.label' => ['required', 'string', 'max:120'],
            'fields.*.enabled' => ['required', 'boolean'],
            'fields.*.required' => ['required', 'boolean'],
        ]);

        SystemSetting::updateOrCreate(
            ['key' => 'registration.fields'],
            [
                'group' => 'registration',
                'value_json' => $validated['fields'],
                'updated_by' => $request->user()->id,
            ]
        );

        AuditLogger::log('settings.registration_fields_updated', $request->user()->id, 'system_setting', null, [
            'count' => count($validated['fields']),
        ], $request, 200);

        return ApiResponse::success(['fields' => $validated['fields']]);
    }

    public function portalConfig(): JsonResponse
    {
        $setting = SystemSetting::where('key', 'portal.intro')->first();
        $val = $setting?->value_json ?? [];

        return ApiResponse::success([
            'intro_enabled' => (bool) ($val['intro_enabled'] ?? true),
            'admin_splash_mode' => in_array($val['admin_splash_mode'] ?? 'every_visit', ['every_visit', 'once_per_session', 'disabled'], true)
                ? ($val['admin_splash_mode'] ?? 'every_visit')
                : 'every_visit',
        ]);
    }

    public function updatePortalConfig(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'تنظیم نمایش انیمیشن ورود فقط برای مدیر سامانه مجاز است.', [], 403);
        }

        $validated = $request->validate([
            'intro_enabled' => ['sometimes', 'boolean'],
            'admin_splash_mode' => ['sometimes', 'in:every_visit,once_per_session,disabled'],
        ]);

        $existing = SystemSetting::firstOrNew(['key' => 'portal.intro']);
        $currentVal = $existing->value_json ?? [];
        $nextVal = [
            'intro_enabled' => array_key_exists('intro_enabled', $validated)
                ? (bool) $validated['intro_enabled']
                : (bool) ($currentVal['intro_enabled'] ?? true),
            'admin_splash_mode' => $validated['admin_splash_mode']
                ?? ($currentVal['admin_splash_mode'] ?? 'every_visit'),
        ];

        $existing->group = 'portal';
        $existing->value_json = $nextVal;
        $existing->updated_by = $request->user()->id;
        $existing->save();

        AuditLogger::log('settings.portal_config_updated', $request->user()->id, 'system_setting', null, $nextVal, $request, 200);

        return ApiResponse::success($nextVal);
    }
}
