<?php

namespace App\Support;

use App\Modules\IAM\Models\SystemSetting;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\Http;

class SmsGatewayService
{
    public function sendSms(string $receptor, string $message, ?string $providerOverride = null): array
    {
        $provider = $providerOverride
            ?? (SystemSetting::where('key', 'integration.sms_provider')->first()?->value_json['active'] ?? 'kavenegar');

        $setting = SystemSetting::where('key', "integration.{$provider}")->first();
        $val = $setting?->value_json ?? [];
        $enabled = (bool) ($val['enabled'] ?? false);
        $secret = '';
        if (! empty($setting?->encrypted_secret)) {
            try {
                $secret = Crypt::decryptString($setting->encrypted_secret);
            } catch (\Throwable) {
                $secret = '';
            }
        }

        $providerLabel = $provider === 'melipayamak' ? 'ملی‌پیامک' : 'کاوه‌نگار';
        if (! $enabled || $secret === '') {
            return [
                'sent' => false,
                'mode' => 'sandbox_simulator',
                'provider' => $provider,
                'message' => "درگاه {$providerLabel} در حالت شبیه‌ساز محلی است (فعال‌سازی یا کلید API تکمیل نشده).",
            ];
        }

        $http = Http::timeout(10);
        if (app()->isLocal()) {
            $http = $http->withoutVerifying();
        }

        try {
            if ($provider === 'kavenegar') {
                $sender = (string) ($val['sender_line'] ?? '');
                $url = "https://api.kavenegar.com/v1/{$secret}/sms/send.json";
                $payload = [
                    'receptor' => $receptor,
                    'message' => $message,
                ];
                if ($sender !== '') {
                    $payload['sender'] = $sender;
                }
                $resp = $http->asForm()->post($url, $payload);
                $json = $resp->json();
                $statusCode = (int) ($json['return']['status'] ?? $resp->status());
                if ($resp->successful() && $statusCode === 200) {
                    return [
                        'sent' => true,
                        'mode' => 'live_gateway',
                        'provider' => 'kavenegar',
                        'message' => "پیامک با موفقیت از طریق وب‌سرویس کاوه‌نگار به {$receptor} ارسال شد.",
                        'gateway_response' => $json['return'] ?? null,
                    ];
                }

                return [
                    'sent' => false,
                    'mode' => 'gateway_error',
                    'provider' => 'kavenegar',
                    'message' => 'خطا از وب‌سرویس کاوه‌نگار: ' . ($json['return']['message'] ?? $resp->body()),
                ];
            }

            // Melipayamak REST API
            $username = (string) ($val['username'] ?? '');
            $sender = (string) ($val['sender_line'] ?? ($val['from_number'] ?? ''));
            $resp = $http->post('https://rest.payamak-panel.com/api/SendSMS/SendSMS', [
                'username' => $username,
                'password' => $secret,
                'to' => $receptor,
                'from' => $sender,
                'text' => $message,
                'isFlash' => false,
            ]);
            $json = $resp->json();
            $retStatus = (int) ($json['RetStatus'] ?? 0);
            if ($resp->successful() && $retStatus === 1) {
                return [
                    'sent' => true,
                    'mode' => 'live_gateway',
                    'provider' => 'melipayamak',
                    'message' => "پیامک با موفقیت از طریق وب‌سرویس ملی‌پیامک به {$receptor} ارسال شد.",
                    'gateway_response' => $json,
                ];
            }

            return [
                'sent' => false,
                'mode' => 'gateway_error',
                'provider' => 'melipayamak',
                'message' => 'خطا از وب‌سرویس ملی‌پیامک: ' . ($json['StrRetStatus'] ?? $resp->body()),
            ];
        } catch (\Throwable $e) {
            return [
                'sent' => false,
                'mode' => 'network_error',
                'provider' => $provider,
                'message' => "عدم برقراری ارتباط با درگاه {$providerLabel}: " . $e->getMessage(),
            ];
        }
    }
}
