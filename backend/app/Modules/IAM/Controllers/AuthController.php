<?php

namespace App\Modules\IAM\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\IAM\Models\MfaChallenge;
use App\Modules\IAM\Models\Role;
use App\Modules\IAM\Models\UserRoleAssignment;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\SmsGatewayService;
use App\Support\TotpHelper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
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

    public function register(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'username' => ['required', 'string', 'min:3', 'max:64', 'unique:users,username'],
            'phone' => ['required', 'string', 'min:10', 'max:20', 'unique:users,phone'],
            'email' => ['nullable', 'email', 'max:160', 'unique:users,email'],
            'password' => ['required', 'string', 'min:8'],
        ]);

        $email = $validated['email'] ?: ($validated['username'] . '@citizen.hezarroosta.ir');
        if (User::where('email', $email)->exists()) {
            $email = $validated['username'] . '_' . random_int(100, 999) . '@citizen.hezarroosta.ir';
        }

        $user = User::create([
            'name' => $validated['name'],
            'username' => $validated['username'],
            'email' => $email,
            'phone' => $validated['phone'],
            'password' => Hash::make($validated['password']),
            'mfa_enabled' => false,
            'is_active' => true,
            'is_demo' => false,
        ]);

        $publicRole = Role::firstOrCreate(
            ['name' => 'public_user'],
            ['display_name' => 'کاربر عادی / شهروند', 'description' => 'دسترسی عمومی', 'is_system' => true]
        );

        UserRoleAssignment::create([
            'user_id' => $user->id,
            'role_id' => $publicRole->id,
            'is_active' => true,
        ]);

        app(SmsGatewayService::class)->sendSms(
            $user->phone,
            "کاربر گرامی {$user->name}، ثبت‌نام شما در سامانه طرح هزار روستا با موفقیت انجام شد."
        );

        $scope = AbacScope::forUser($user->fresh());

        return $this->issueSessionResponse($user, $scope, $request, 'auth.registered');
    }

    public function requestOtp(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'phone' => ['required', 'string', 'min:10', 'max:20'],
        ]);

        $phone = trim($validated['phone']);
        $user = User::where('phone', $phone)->first();
        if (! $user) {
            return ApiResponse::error('USER_NOT_FOUND', 'حساب کاربری با این شماره موبایل یافت نشد. لطفاً ابتدا ثبت‌نام کنید.', [], 404);
        }
        if (! $user->is_active) {
            return ApiResponse::error('USER_INACTIVE', 'حساب کاربری غیرفعال است.', [], 403);
        }

        $code = str_pad((string) random_int(100000, 999999), 6, '0', STR_PAD_LEFT);
        Cache::put("sms_otp:{$phone}", $code, now()->addMinutes(5));
        Log::info("SMS OTP for {$phone}: {$code}");

        $smsRes = app(SmsGatewayService::class)->sendSms(
            $phone,
            "کد ورود ۶ رقمی شما به سامانه طرح هزار روستا: {$code}"
        );

        return ApiResponse::success([
            'sent' => true,
            'expires_in_seconds' => 300,
            'gateway_mode' => $smsRes['mode'] ?? 'sandbox_simulator',
            'message' => ($smsRes['sent'] ?? false)
                ? 'کد تایید ۶ رقمی به شماره موبایل شما پیامک شد.'
                : 'کد تایید ۶ رقمی صادر شد (در حالت شبیه‌ساز محلی، کد در storage/logs/laravel.log ثبت شده است).',
        ]);
    }

    public function verifyOtp(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'phone' => ['required', 'string', 'min:10', 'max:20'],
            'code' => ['required', 'string', 'size:6'],
        ]);

        $phone = trim($validated['phone']);
        $cached = Cache::get("sms_otp:{$phone}");
        if (! $cached || ! hash_equals((string) $cached, trim($validated['code']))) {
            return ApiResponse::error('INVALID_OTP', 'کد پیامکی واردشده نادرست یا منقضی شده است.', [], 422);
        }

        Cache::forget("sms_otp:{$phone}");
        $user = User::where('phone', $phone)->firstOrFail();
        if (! $user->is_active) {
            return ApiResponse::error('USER_INACTIVE', 'حساب کاربری غیرفعال است.', [], 403);
        }

        $scope = AbacScope::forUser($user);

        return $this->issueSessionResponse($user, $scope, $request, 'auth.otp_login');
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
