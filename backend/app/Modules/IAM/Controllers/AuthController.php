<?php

namespace App\Modules\IAM\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\IAM\Models\MfaChallenge;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\TotpHelper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'login' => ['nullable', 'string'],
            'email' => ['nullable', 'string'],
            'username' => ['nullable', 'string'],
            'password' => ['required', 'string'],
            'mfa_code' => ['nullable', 'string'],
        ]);

        $identifier = trim((string) ($validated['login'] ?? $validated['email'] ?? $validated['username'] ?? ''));
        if ($identifier === '') {
            return ApiResponse::error('VALIDATION_ERROR', 'نام کاربری یا ایمیل الزامی است.', ['login' => ['فیلد ورود خالی است.']], 422);
        }

        $user = User::query()
            ->where('email', $identifier)
            ->orWhere('username', $identifier)
            ->first();

        if (! $user || ! $user->is_active || ! Hash::check($validated['password'], $user->password)) {
            AuditLogger::log('auth.login_failed', $user?->id, 'user', $user?->id, [
                'identifier' => $identifier,
            ], $request, 401);

            return ApiResponse::error('INVALID_CREDENTIALS', 'نام کاربری یا رمز عبور نادرست است.', [], 401);
        }

        $scope = AbacScope::forUser($user);
        $requiredRoles = config('hezar_roosta.mfa.required_roles', []);
        $requiresMfa = $user->mfa_enabled || count(array_intersect($scope->roles, $requiredRoles)) > 0;

        if ($requiresMfa) {
            $mfaCode = $validated['mfa_code'] ?? null;

            if ($mfaCode !== null && $mfaCode !== '') {
                $totpValid = $user->mfa_secret ? TotpHelper::verifyCode($user->mfa_secret, $mfaCode) : false;
                if (! $totpValid) {
                    AuditLogger::log('auth.mfa_failed', $user->id, 'user', $user->id, ['method' => 'inline_totp'], $request, 401);

                    return ApiResponse::error('INVALID_MFA_CODE', 'کد احراز هویت دومرحله‌ای نامعتبر است.', [], 401);
                }
            } else {
                $otp = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
                $challengeToken = Str::random(48);
                $ttlMinutes = (int) config('hezar_roosta.mfa.challenge_ttl_minutes', 10);

                MfaChallenge::create([
                    'user_id' => $user->id,
                    'challenge_token' => $challengeToken,
                    'channel' => config('hezar_roosta.mfa.driver', 'log') === 'totp' && $user->mfa_secret ? 'totp' : 'otp_log',
                    'code_hash' => Hash::make($otp),
                    'expires_at' => now()->addMinutes($ttlMinutes),
                    'ip_address' => $request->ip(),
                ]);

                // OD-06: Log-based OTP simulator driver for local/staging environments
                Log::info('[MFA_OTP] Challenge issued', [
                    'user_id' => $user->id,
                    'email' => $user->email,
                    'otp' => $otp,
                    'challenge_token' => $challengeToken,
                ]);

                AuditLogger::log('auth.mfa_challenged', $user->id, 'user', $user->id, [], $request, 200);

                return ApiResponse::success([
                    'mfa_required' => true,
                    'challenge_token' => $challengeToken,
                    'channel' => 'otp_log',
                    'expires_in_seconds' => $ttlMinutes * 60,
                    'token' => null,
                    'user' => $this->formatUser($user),
                    'roles' => $scope->roles,
                    'scopes' => $scope->toArray(),
                ]);
            }
        }

        return $this->issueSessionResponse($user, $scope, $request, 'auth.login');
    }

    public function verifyMfa(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'challenge_token' => ['required', 'string'],
            'code' => ['required', 'string'],
        ]);

        $challenge = MfaChallenge::query()
            ->with('user')
            ->where('challenge_token', $validated['challenge_token'])
            ->first();

        if (! $challenge || $challenge->verified_at !== null || $challenge->expires_at->isPast()) {
            return ApiResponse::error('MFA_CHALLENGE_EXPIRED', 'چالش احراز هویت دومرحله‌ای منقضی یا نامعتبر است.', [], 401);
        }

        if ($challenge->attempts >= 5) {
            return ApiResponse::error('MFA_TOO_MANY_ATTEMPTS', 'تعداد تلاش‌های ناموفق بیش از حد مجاز است.', [], 429);
        }

        $user = $challenge->user;
        $code = trim($validated['code']);
        $totpMatch = $user->mfa_secret ? TotpHelper::verifyCode($user->mfa_secret, $code) : false;
        $otpMatch = $challenge->code_hash ? Hash::check($code, $challenge->code_hash) : false;

        if (! $totpMatch && ! $otpMatch) {
            $challenge->increment('attempts');
            AuditLogger::log('auth.mfa_failed', $user->id, 'mfa_challenge', $challenge->id, ['attempts' => $challenge->attempts], $request, 401);

            return ApiResponse::error('INVALID_MFA_CODE', 'کد احراز هویت دومرحله‌ای نادرست است.', [], 401);
        }

        $challenge->update(['verified_at' => now()]);
        $scope = AbacScope::forUser($user);

        return $this->issueSessionResponse($user, $scope, $request, 'auth.mfa_verified');
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user && $user->currentAccessToken()) {
            $user->currentAccessToken()->delete();
        }

        AuditLogger::log('auth.logout', $user?->id, 'user', $user?->id, [], $request, 200);

        return ApiResponse::success(['logged_out' => true]);
    }

    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = AbacScope::forUser($user);

        return ApiResponse::success([
            'user' => $this->formatUser($user),
            'roles' => $scope->roles,
            'scopes' => $scope->toArray(),
            'assignments' => $scope->assignments->map(fn ($a) => [
                'id' => $a->id,
                'role' => $a->role?->name,
                'role_display_name' => $a->role?->display_name,
                'company_id' => $a->company_id,
                'company_name' => $a->company?->name,
                'province_id' => $a->province_id,
                'province_name' => $a->province?->name,
                'village_id' => $a->village_id,
                'project_id' => $a->project_id,
                'valid_from' => $a->valid_from?->toIso8601String(),
                'valid_until' => $a->valid_until?->toIso8601String(),
            ])->values(),
        ]);
    }

    private function issueSessionResponse(User $user, AbacScope $scope, Request $request, string $auditAction): JsonResponse
    {
        $user->update(['last_login_at' => now()]);
        $token = $user->createToken('api-v1-token', ['*'])->plainTextToken;

        AuditLogger::log($auditAction, $user->id, 'user', $user->id, [
            'roles' => $scope->roles,
        ], $request, 200);

        return ApiResponse::success([
            'mfa_required' => false,
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => $this->formatUser($user),
            'roles' => $scope->roles,
            'scopes' => $scope->toArray(),
        ]);
    }

    private function formatUser(User $user): array
    {
        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->username,
            'email' => $user->email,
            'mfa_enabled' => $user->mfa_enabled,
            'is_demo' => $user->is_demo,
            'last_login_at' => $user->last_login_at?->toIso8601String(),
        ];
    }
}
