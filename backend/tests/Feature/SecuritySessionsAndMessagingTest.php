<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SecuritySessionsAndMessagingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed();
    }

    public function test_admin_can_list_sessions_and_revoke_and_deactivate_user(): void
    {
        $admin = User::where('email', 'admin@hezarroosta.ir')->firstOrFail();
        $pmAgri = User::where('email', 'pm.agri@hezarroosta.ir')->firstOrFail();

        $pmToken = $pmAgri->createToken('pm-device');
        $adminToken = $admin->createToken('admin-device');

        // 1. Holding admin lists sessions & security summary
        $sessionsRes = $this->withHeader('Authorization', 'Bearer ' . $adminToken->plainTextToken)
            ->getJson('/api/v1/iam/sessions');
        $sessionsRes->assertOk()->assertJsonPath('success', true);
        $this->assertGreaterThanOrEqual(2, count($sessionsRes->json('data')));

        $secRes = $this->withHeader('Authorization', 'Bearer ' . $adminToken->plainTextToken)
            ->getJson('/api/v1/iam/security-summary');
        $secRes->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.chain_integrity.valid', true);

        // 2. Non-admin PM cannot revoke admin's session
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer ' . $pmToken->plainTextToken)
            ->deleteJson('/api/v1/iam/sessions/' . $adminToken->accessToken->id)
            ->assertStatus(403);

        // 3. Deactivating user immediately revokes all active tokens
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer ' . $adminToken->plainTextToken)
            ->patchJson("/api/v1/iam/users/{$pmAgri->id}/status", ['is_active' => false])
            ->assertOk()
            ->assertJsonPath('data.user.is_active', false);

        $this->assertSame(0, $pmAgri->fresh()->tokens()->count());
    }

    public function test_internal_messaging_and_broadcast_notifications(): void
    {
        $admin = User::where('email', 'admin@hezarroosta.ir')->firstOrFail();
        $villageLead = User::where('email', 'lead.masouleh@hezarroosta.ir')->firstOrFail();

        $adminToken = $admin->createToken('admin')->plainTextToken;
        $leadToken = $villageLead->createToken('lead')->plainTextToken;

        // Direct message to village_lead (کمر‌بسته روستا)
        $msgRes = $this->withHeader('Authorization', 'Bearer ' . $adminToken)
            ->postJson('/api/v1/messages', [
                'recipient_id' => $villageLead->id,
                'subject' => 'بررسی میدانی فوری',
                'body' => 'لطفاً وضعیت آب روستا را تایید کنید.',
                'priority' => 'high',
            ]);
        $msgRes->assertStatus(201)->assertJsonPath('success', true);
        $msgId = $msgRes->json('data.id');

        // Village lead reads inbox and marks message read
        $this->app['auth']->forgetGuards();
        $inboxRes = $this->withHeader('Authorization', 'Bearer ' . $leadToken)
            ->getJson('/api/v1/messages?box=inbox');
        $inboxRes->assertOk();
        $this->assertGreaterThanOrEqual(1, count($inboxRes->json('data')));

        $this->withHeader('Authorization', 'Bearer ' . $leadToken)
            ->postJson("/api/v1/messages/{$msgId}/read")
            ->assertOk();

        // Broadcast notification to village_lead role
        $this->app['auth']->forgetGuards();
        $this->withHeader('Authorization', 'Bearer ' . $adminToken)
            ->postJson('/api/v1/notifications/broadcast', [
                'title' => 'فراخوان تکمیل شناسنامه',
                'body' => 'تمام کمربسته‌ها تا فردا اطلاعات را تکمیل کنند.',
                'target_role' => 'village_lead',
            ])
            ->assertStatus(201)
            ->assertJsonPath('data.recipients_count', 1);
    }

    public function test_gis_and_public_map_include_province_zones_without_leaking_financials(): void
    {
        $publicRes = $this->getJson('/api/v1/public/map');
        $publicRes->assertOk()
            ->assertJsonPath('data.type', 'FeatureCollection');
        $this->assertNotEmpty($publicRes->json('data.zones'));
        $this->assertStringNotContainsString('budget_rial', $publicRes->getContent());

        $admin = User::where('email', 'admin@hezarroosta.ir')->firstOrFail();
        $gisRes = $this->actingAs($admin)->getJson('/api/v1/gis/layers');
        $gisRes->assertOk();
        $this->assertNotEmpty($gisRes->json('data.zones'));
    }

    public function test_integrations_settings_and_scoped_excel_export(): void
    {
        $admin = User::where('email', 'admin@hezarroosta.ir')->firstOrFail();

        $this->actingAs($admin)
            ->getJson('/api/v1/iam/settings/integrations')
            ->assertOk()
            ->assertJsonPath('data.openai.anonymize_pii', true);

        $this->actingAs($admin)
            ->putJson('/api/v1/iam/settings/integrations', [
                'kavenegar' => [
                    'enabled' => false,
                    'api_key' => 'test-secret-key-1234',
                    'sender_line' => '10004346',
                    'otp_template' => 'hr-otp',
                ],
                'openai' => [
                    'enabled' => false,
                    'api_key' => 'sk-test-secret-5678',
                    'model' => 'gpt-4o-mini',
                    'temperature' => 0.2,
                ],
            ])
            ->assertOk()
            ->assertJsonPath('data.kavenegar.has_api_key', true)
            ->assertJsonPath('data.openai.has_api_key', true);

        $this->actingAs($admin)
            ->get('/api/v1/reports/export?type=projects&format=xlsx')
            ->assertOk();
    }
}
