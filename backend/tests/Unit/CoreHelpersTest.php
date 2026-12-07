<?php

namespace Tests\Unit;

use App\Modules\AIProxy\Services\AiGatewayService;
use App\Support\SpatialHelper;
use App\Support\TotpHelper;
use PHPUnit\Framework\TestCase;

class CoreHelpersTest extends TestCase
{
    public function test_haversine_distance_between_tehran_and_rasht(): void
    {
        $km = SpatialHelper::haversineKm(35.6892, 51.3890, 37.2808, 49.5832);
        $this->assertGreaterThan(220, $km);
        $this->assertLessThan(260, $km);
    }

    public function test_totp_code_generation_and_verification(): void
    {
        $secret = 'JBSWY3DPEHPK3PXP';
        $code = TotpHelper::getCode($secret);
        $this->assertMatchesRegularExpression('/^\d{6}$/', $code);
        $this->assertTrue(TotpHelper::verifyCode($secret, $code));
        $this->assertFalse(TotpHelper::verifyCode($secret, '999999'));
    }

    public function test_ai_gateway_redacts_pii(): void
    {
        $service = new AiGatewayService();
        $redacted = $service->redactPii('تماس با 09121234567 یا test@example.com با کد ملی 1234567890');

        $this->assertStringNotContainsString('09121234567', $redacted);
        $this->assertStringNotContainsString('test@example.com', $redacted);
        $this->assertStringNotContainsString('1234567890', $redacted);
        $this->assertStringContainsString('[REDACTED_PHONE]', $redacted);
        $this->assertStringContainsString('[REDACTED_EMAIL]', $redacted);
        $this->assertStringContainsString('[REDACTED_NATIONAL_ID]', $redacted);
    }
}
