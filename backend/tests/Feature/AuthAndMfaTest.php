<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\TotpHelper;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthAndMfaTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_unauthenticated_request_returns_standard_401_json(): void
    {
        $response = $this->getJson('/api/v1/auth/me');

        $response->assertStatus(401)
            ->assertJson([
                'success' => false,
                'error' => [
                    'code' => 'UNAUTHENTICATED',
                ],
            ]);
    }

    public function test_non_mfa_user_logs_in_and_receives_token_and_scopes(): void
    {
        $response = $this->postJson('/api/v1/auth/login', [
            'email' => 'pm.agri@hezarroosta.ir',
            'password' => 'Demo@PmAgri1405!',
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('success', true)
            ->assertJsonPath('data.mfa_required', false)
            ->assertJsonPath('data.roles.0', 'company_pm');

        $token = $response->json('data.token');
        $this->assertNotEmpty($token);

        $me = $this->withToken($token)->getJson('/api/v1/auth/me');
        $me->assertStatus(200)
            ->assertJsonPath('data.user.email', 'pm.agri@hezarroosta.ir');

        $this->withToken($token)->postJson('/api/v1/auth/logout')
            ->assertStatus(200)
            ->assertJsonPath('data.logged_out', true);
    }

    public function test_sensitive_role_requires_mfa_challenge_and_verifies_totp(): void
    {
        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'admin@hezarroosta.ir',
            'password' => 'Demo@Admin1405!',
        ]);

        $login->assertStatus(200)
            ->assertJsonPath('data.mfa_required', true)
            ->assertJsonPath('data.token', null);

        $challengeToken = $login->json('data.challenge_token');
        $this->assertNotEmpty($challengeToken);

        // Wrong MFA code must fail
        $this->postJson('/api/v1/auth/mfa/verify', [
            'challenge_token' => $challengeToken,
            'code' => '000000',
        ])->assertStatus(401)
            ->assertJsonPath('error.code', 'INVALID_MFA_CODE');

        // Valid TOTP code succeeds
        $admin = User::where('email', 'admin@hezarroosta.ir')->firstOrFail();
        $validCode = TotpHelper::getCode($admin->mfa_secret);

        $verify = $this->postJson('/api/v1/auth/mfa/verify', [
            'challenge_token' => $challengeToken,
            'code' => $validCode,
        ]);

        $verify->assertStatus(200)
            ->assertJsonPath('data.mfa_required', false)
            ->assertJsonPath('data.roles.0', 'holding_admin');
        $this->assertNotEmpty($verify->json('data.token'));
    }

    public function test_inline_totp_login_issues_token_immediately(): void
    {
        $exec = User::where('email', 'exec@hezarroosta.ir')->firstOrFail();
        $validCode = TotpHelper::getCode($exec->mfa_secret);

        $response = $this->postJson('/api/v1/auth/login', [
            'username' => 'holding_exec',
            'password' => 'Demo@Exec1405!',
            'mfa_code' => $validCode,
        ]);

        $response->assertStatus(200)
            ->assertJsonPath('data.mfa_required', false);
        $this->assertNotEmpty($response->json('data.token'));
    }
}
