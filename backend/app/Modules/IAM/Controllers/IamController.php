<?php

namespace App\Modules\IAM\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\IAM\Models\AuditLog;
use App\Modules\IAM\Models\Organization;
use App\Modules\IAM\Models\Permission;
use App\Modules\IAM\Models\Province;
use App\Modules\IAM\Models\Role;
use App\Modules\IAM\Models\UserRoleAssignment;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\SmsGatewayService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Laravel\Sanctum\PersonalAccessToken;

class IamController extends Controller
{
    public function organizations(): JsonResponse
    {
        $orgs = Organization::query()
            ->with('parent:id,name')
            ->orderBy('id')
            ->get();

        return ApiResponse::success($orgs, ['total' => $orgs->count()]);
    }

    public function storeOrganization(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ایجاد ساختار سازمانی فقط برای مدیر هلدینگ مجاز است.', [], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:150'],
            'type' => ['required', 'in:holding,subsidiary'],
            'sector' => ['required', 'string', 'max:64'],
            'parent_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'national_id' => ['nullable', 'string', 'max:32'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['boolean'],
        ]);

        $org = Organization::create([
            'name' => $validated['name'],
            'slug' => \Illuminate\Support\Str::slug($validated['name']) ?: ('org-' . time()),
            'type' => $validated['type'],
            'sector' => $validated['sector'],
            'parent_id' => $validated['parent_id'] ?? null,
            'national_id' => $validated['national_id'] ?? null,
            'description' => $validated['description'] ?? null,
            'is_active' => $validated['is_active'] ?? true,
            'is_demo' => false,
        ]);

        AuditLogger::log('organization.created', $request->user()->id, 'organization', $org->id, ['name' => $org->name], $request, 201);

        return ApiResponse::success($org->load('parent:id,name'), [], 201);
    }

    public function updateOrganization(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ویرایش ساختار سازمانی فقط برای مدیر هلدینگ مجاز است.', [], 403);
        }

        $org = Organization::findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:150'],
            'type' => ['sometimes', 'in:holding,subsidiary'],
            'sector' => ['sometimes', 'string', 'max:64'],
            'parent_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'national_id' => ['nullable', 'string', 'max:32'],
            'description' => ['nullable', 'string', 'max:500'],
            'is_active' => ['boolean'],
        ]);

        $org->update($validated);
        AuditLogger::log('organization.updated', $request->user()->id, 'organization', $org->id, ['name' => $org->name], $request, 200);

        return ApiResponse::success($org->fresh()->load('parent:id,name'));
    }

    public function provinces(): JsonResponse
    {
        $provinces = Province::query()
            ->with('counties')
            ->orderBy('id')
            ->get();

        return ApiResponse::success($provinces, ['total' => $provinces->count()]);
    }

    public function roles(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی مشاهده نقش‌ها برای شما مجاز نیست.', [], 403);
        }

        $roles = Role::query()->with('permissions')->orderBy('id')->get();

        return ApiResponse::success($roles, ['total' => $roles->count()]);
    }

    public function storeRole(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole('holding_admin')) {
            AuditLogger::log('scope.denied', $request->user()->id, 'role', null, ['action' => 'storeRole'], $request, 403);

            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط مدیر کل هلدینگ مجاز به ایجاد نقش است.', [], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:64', 'unique:roles,name'],
            'display_name' => ['required', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'permissions' => ['nullable', 'array'],
            'permissions.*' => ['string', 'exists:permissions,name'],
        ]);

        $role = Role::create([
            'name' => $validated['name'],
            'display_name' => $validated['display_name'],
            'description' => $validated['description'] ?? null,
            'is_system' => false,
        ]);

        if (! empty($validated['permissions'])) {
            $permIds = Permission::whereIn('name', $validated['permissions'])->pluck('id');
            $role->permissions()->sync($permIds);
        }

        AuditLogger::log('role.created', $request->user()->id, 'role', $role->id, ['name' => $role->name], $request, 201);

        return ApiResponse::success($role->load('permissions'), [], 201);
    }

    public function updateRole(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole('holding_admin')) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط مدیر کل هلدینگ مجاز به ویرایش نقش است.', [], 403);
        }

        $role = Role::findOrFail($id);
        $validated = $request->validate([
            'display_name' => ['sometimes', 'string', 'max:120'],
            'description' => ['nullable', 'string'],
            'permissions' => ['sometimes', 'array'],
            'permissions.*' => ['string', 'exists:permissions,name'],
        ]);

        $role->update(collect($validated)->only(['display_name', 'description'])->toArray());
        if (array_key_exists('permissions', $validated)) {
            $permIds = Permission::whereIn('name', $validated['permissions'])->pluck('id');
            $role->permissions()->sync($permIds);
        }

        AuditLogger::log('role.updated', $request->user()->id, 'role', $role->id, ['name' => $role->name], $request, 200);

        return ApiResponse::success($role->load('permissions'));
    }

    public function users(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm', 'support_agent'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی مشاهده فهرست کاربران مجاز نیست.', [], 403);
        }

        $query = User::query()->with([
            'roleAssignments.role',
            'roleAssignments.company',
            'roleAssignments.province',
            'roleAssignments.village:id,name,code',
            'roleAssignments.project:id,code,title',
        ]);

        if (! $scope->isHoldingWide() && ! empty($scope->companyIds)) {
            $companyIds = $scope->companyIds;
            $query->whereHas('roleAssignments', fn ($q) => $q->whereIn('company_id', $companyIds));
        }

        $users = $query->orderBy('id')->paginate((int) $request->input('per_page', 25));

        return ApiResponse::success($users->items(), [
            'page' => $users->currentPage(),
            'per_page' => $users->perPage(),
            'total' => $users->total(),
        ]);
    }

    public function storeUser(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط مدیر هلدینگ یا مدیرعامل شرکت مجاز به ایجاد کاربر است.', [], 403);
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'username' => ['required', 'string', 'max:64', 'unique:users,username'],
            'email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:32'],
            'password' => ['required', 'string', 'min:8'],
            'mfa_enabled' => ['boolean'],
        ]);

        $user = User::create([
            'name' => $validated['name'],
            'username' => $validated['username'],
            'email' => $validated['email'],
            'phone' => $validated['phone'] ?? null,
            'password' => Hash::make($validated['password']),
            'mfa_enabled' => (bool) ($validated['mfa_enabled'] ?? false),
            'is_active' => true,
            'is_demo' => false,
        ]);

        AuditLogger::log('user.created', $request->user()->id, 'user', $user->id, ['username' => $user->username], $request, 201);

        return ApiResponse::success($user, [], 201);
    }

    public function updateUser(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ویرایش اطلاعات کاربران فقط برای مدیر هلدینگ یا مدیرعامل مجاز است.', [], 403);
        }

        $target = User::findOrFail($id);
        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'username' => ['sometimes', 'string', 'max:64', 'unique:users,username,' . $target->id],
            'email' => ['sometimes', 'email', 'unique:users,email,' . $target->id],
            'phone' => ['nullable', 'string', 'max:32'],
            'national_id' => ['nullable', 'string', 'max:20'],
            'education' => ['nullable', 'string', 'max:80'],
            'province_name' => ['nullable', 'string', 'max:120'],
            'county_name' => ['nullable', 'string', 'max:120'],
            'village_name' => ['nullable', 'string', 'max:120'],
            'mfa_enabled' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'password' => ['nullable', 'string', 'min:8'],
        ]);

        $updates = array_filter([
            'name' => $validated['name'] ?? null,
            'username' => $validated['username'] ?? null,
            'email' => $validated['email'] ?? null,
            'phone' => array_key_exists('phone', $validated) ? $validated['phone'] : null,
            'national_id' => array_key_exists('national_id', $validated) ? $validated['national_id'] : null,
            'education' => array_key_exists('education', $validated) ? $validated['education'] : null,
            'province_name' => array_key_exists('province_name', $validated) ? $validated['province_name'] : null,
            'county_name' => array_key_exists('county_name', $validated) ? $validated['county_name'] : null,
            'village_name' => array_key_exists('village_name', $validated) ? $validated['village_name'] : null,
            'mfa_enabled' => array_key_exists('mfa_enabled', $validated) ? (bool) $validated['mfa_enabled'] : null,
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : null,
        ], fn ($v) => $v !== null);

        if (! empty($validated['password'])) {
            $updates['password'] = Hash::make($validated['password']);
        }

        $target->update($updates);
        if (array_key_exists('is_active', $updates) && ! $updates['is_active']) {
            $target->tokens()->delete();
        }

        AuditLogger::log('user.updated', $request->user()->id, 'user', $target->id, ['fields' => array_keys($updates)], $request, 200);

        return ApiResponse::success($target->fresh());
    }

    public function sendUserSms(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'support_agent'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'شما مجوز ارسال پیامک به کاربران را ندارید.', [], 403);
        }

        $target = User::findOrFail($id);
        if (! $target->phone) {
            return ApiResponse::error('NO_PHONE', 'برای این کاربر شماره موبایل ثبت نشده است.', [], 422);
        }

        $validated = $request->validate([
            'message' => ['required', 'string', 'min:3', 'max:500'],
        ]);

        $res = app(SmsGatewayService::class)->sendSms($target->phone, $validated['message']);
        AuditLogger::log('user.sms_sent', $request->user()->id, 'user', $target->id, [
            'mode' => $res['mode'] ?? 'sandbox',
            'sent' => $res['sent'] ?? false,
        ], $request, 200);

        return ApiResponse::success($res);
    }

    public function updateAssignments(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'company_ceo'])) {
            AuditLogger::log('scope.denied', $request->user()->id, 'user_role_assignment', $id, [], $request, 403);

            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز تغییر انتساب نقش کاربر را ندارید.', [], 403);
        }

        $targetUser = User::findOrFail($id);

        $validated = $request->validate([
            'assignments' => ['required', 'array', 'min:1'],
            'assignments.*.role' => ['required', 'string', 'exists:roles,name'],
            'assignments.*.company_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'assignments.*.province_id' => ['nullable', 'integer', 'exists:provinces,id'],
            'assignments.*.village_id' => ['nullable', 'integer', 'exists:villages,id'],
            'assignments.*.village_ids' => ['nullable', 'array'],
            'assignments.*.village_ids.*' => ['integer', 'exists:villages,id'],
            'assignments.*.project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'assignments.*.delegated_by' => ['nullable', 'integer', 'exists:users,id'],
            'assignments.*.delegation_reason' => ['nullable', 'string', 'max:255'],
            'assignments.*.valid_from' => ['nullable', 'date'],
            'assignments.*.valid_until' => ['nullable', 'date'],
        ]);

        // Company CEO can only assign non-holding roles within their own company scope
        if (! $scope->hasRole('holding_admin')) {
            foreach ($validated['assignments'] as $item) {
                if (in_array($item['role'], ['holding_admin', 'holding_exec'], true)) {
                    return ApiResponse::error('FORBIDDEN_SCOPE', 'مدیرعامل شرکت نمی‌تواند نقش سطح هلدینگ اعطا کند.', [], 403);
                }
                if (empty($item['company_id']) || ! in_array((int) $item['company_id'], $scope->companyIds, true)) {
                    return ApiResponse::error('FORBIDDEN_SCOPE', 'انتساب کاربر خارج از محدوده شرکت شما مجاز نیست.', [], 403);
                }
            }
        }

        $targetUser->roleAssignments()->update(['is_active' => false]);

        $created = [];
        $kamarVillageIds = [];
        foreach ($validated['assignments'] as $item) {
            $role = Role::where('name', $item['role'])->firstOrFail();
            $villageIds = ! empty($item['village_ids'])
                ? array_values(array_unique(array_map('intval', $item['village_ids'])))
                : (! empty($item['village_id']) ? [(int) $item['village_id']] : []);

            if (empty($villageIds)) {
                $created[] = UserRoleAssignment::create([
                    'user_id' => $targetUser->id,
                    'role_id' => $role->id,
                    'company_id' => $item['company_id'] ?? null,
                    'province_id' => $item['province_id'] ?? null,
                    'village_id' => null,
                    'project_id' => $item['project_id'] ?? null,
                    'delegated_by' => $item['delegated_by'] ?? $request->user()->id,
                    'delegation_reason' => $item['delegation_reason'] ?? null,
                    'valid_from' => $item['valid_from'] ?? null,
                    'valid_until' => $item['valid_until'] ?? null,
                    'is_active' => true,
                    'is_demo' => false,
                ]);
            } else {
                foreach ($villageIds as $vid) {
                    $village = \App\Modules\Villages\Models\Village::find($vid);
                    $created[] = UserRoleAssignment::create([
                        'user_id' => $targetUser->id,
                        'role_id' => $role->id,
                        'company_id' => $item['company_id'] ?? null,
                        'province_id' => $village?->province_id ?? ($item['province_id'] ?? null),
                        'village_id' => $vid,
                        'project_id' => $item['project_id'] ?? null,
                        'delegated_by' => $item['delegated_by'] ?? $request->user()->id,
                        'delegation_reason' => $item['delegation_reason'] ?? null,
                        'valid_from' => $item['valid_from'] ?? null,
                        'valid_until' => $item['valid_until'] ?? null,
                        'is_active' => true,
                        'is_demo' => false,
                    ]);
                    if (in_array($item['role'], ['village_lead', 'kamarbasteh'], true)) {
                        $kamarVillageIds[] = $vid;
                    }
                }
            }
        }

        // Sync assigned_kamarbasteh_id on villages so /kamarbasteh hierarchy & map reflect changes immediately
        if (! empty($kamarVillageIds)) {
            \App\Modules\Villages\Models\Village::whereIn('id', $kamarVillageIds)
                ->update(['assigned_kamarbasteh_id' => $targetUser->id]);
        }

        AuditLogger::log('role.assigned', $request->user()->id, 'user', $targetUser->id, [
            'roles' => collect($validated['assignments'])->pluck('role')->all(),
        ], $request, 200);

        return ApiResponse::success($targetUser->roleAssignments()->where('is_active', true)->with('role')->get());
    }

    public function auditLogs(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            AuditLogger::log('scope.denied', $request->user()->id, 'audit_log', null, [], $request, 403);

            return ApiResponse::error('FORBIDDEN_SCOPE', 'مشاهده گزارش ممیزی تغییرناپذیر فقط برای هلدینگ مجاز است.', [], 403);
        }

        $query = AuditLog::query()->with('user:id,name,username,email')->orderByDesc('id');
        if ($action = $request->input('action')) {
            $query->where('action', $action);
        }

        $logs = $query->paginate((int) $request->input('per_page', 30));
        $chain = AuditLogger::verifyChain();

        return ApiResponse::success($logs->items(), [
            'page' => $logs->currentPage(),
            'per_page' => $logs->perPage(),
            'total' => $logs->total(),
            'chain_integrity' => $chain,
        ]);
    }

    public function updateUserStatus(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط مدیر کل هلدینگ یا مدیرعامل شرکت مجاز به تغییر وضعیت حساب است.', [], 403);
        }

        $target = User::findOrFail($id);
        if ($target->id === $request->user()->id) {
            return ApiResponse::error('INVALID_OPERATION', 'امکان غیرفعال‌سازی حساب کاربری خودتان وجود ندارد.', [], 422);
        }

        if (! $scope->isHoldingWide()) {
            $targetCompanies = $target->roleAssignments()->where('is_active', true)->pluck('company_id')->filter()->all();
            if (empty(array_intersect($targetCompanies, $scope->companyIds))) {
                return ApiResponse::error('FORBIDDEN_SCOPE', 'کاربر انتخاب‌شده خارج از شرکت تحت مدیریت شماست.', [], 403);
            }
        }

        $validated = $request->validate([
            'is_active' => ['required', 'boolean'],
        ]);

        $target->update(['is_active' => $validated['is_active']]);

        $revokedTokens = 0;
        if (! $validated['is_active']) {
            $revokedTokens = $target->tokens()->delete();
        }

        AuditLogger::log('user.status_changed', $request->user()->id, 'user', $target->id, [
            'is_active' => $validated['is_active'],
            'revoked_tokens' => $revokedTokens,
        ], $request, 200);

        return ApiResponse::success([
            'user' => $target->fresh(),
            'revoked_tokens' => $revokedTokens,
        ]);
    }

    public function sessions(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = AbacScope::forUser($user);
        $currentTokenId = $user->currentAccessToken()?->id;

        $query = PersonalAccessToken::query()
            ->where('tokenable_type', User::class)
            ->orderByDesc('last_used_at')
            ->orderByDesc('id');

        if ($scope->isHoldingWide()) {
            // Holding Admin/Exec views all active sessions
        } elseif ($scope->hasRole('company_ceo') && ! empty($scope->companyIds)) {
            $companyUserIds = UserRoleAssignment::query()
                ->whereIn('company_id', $scope->companyIds)
                ->pluck('user_id')
                ->unique()
                ->all();
            $query->whereIn('tokenable_id', array_unique(array_merge($companyUserIds, [$user->id])));
        } else {
            $query->where('tokenable_id', $user->id);
        }

        $tokens = $query->limit(100)->get();
        $userMap = User::with(['roleAssignments' => fn ($q) => $q->where('is_active', true)->with('role:id,name,display_name')])
            ->whereIn('id', $tokens->pluck('tokenable_id')->unique()->all())
            ->get()
            ->keyBy('id');

        $items = $tokens->map(function (PersonalAccessToken $token) use ($userMap, $currentTokenId) {
            $u = $userMap->get($token->tokenable_id);
            return [
                'id' => $token->id,
                'user_id' => $token->tokenable_id,
                'user_name' => $u?->name ?? 'نامشخص',
                'user_email' => $u?->email,
                'roles' => $u?->roleAssignments->pluck('role.name')->filter()->values()->all() ?? [],
                'token_name' => $token->name,
                'abilities' => $token->abilities,
                'last_used_at' => $token->last_used_at?->toIso8601String(),
                'created_at' => $token->created_at?->toIso8601String(),
                'expires_at' => $token->expires_at?->toIso8601String(),
                'is_current' => $currentTokenId !== null && (int) $token->id === (int) $currentTokenId,
            ];
        })->values();

        return ApiResponse::success($items, ['total' => $items->count()]);
    }

    public function revokeSession(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $scope = AbacScope::forUser($user);
        $token = PersonalAccessToken::findOrFail($id);

        if ((int) $token->tokenable_id !== (int) $user->id && ! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی ابطال این نشست وجود ندارد.', [], 403);
        }

        if ((int) $token->tokenable_id !== (int) $user->id && ! $scope->isHoldingWide()) {
            $targetUser = User::find($token->tokenable_id);
            $targetCompanies = $targetUser?->roleAssignments()->where('is_active', true)->pluck('company_id')->filter()->all() ?? [];
            if (empty(array_intersect($targetCompanies, $scope->companyIds))) {
                return ApiResponse::error('FORBIDDEN_SCOPE', 'ابطال نشست کاربر خارج از محدوده شرکت مجاز نیست.', [], 403);
            }
        }

        $targetUserId = $token->tokenable_id;
        $token->delete();

        AuditLogger::log('security.session_revoked', $user->id, 'personal_access_token', $id, [
            'target_user_id' => $targetUserId,
        ], $request, 200);

        return ApiResponse::success(['revoked' => true, 'session_id' => $id]);
    }

    public function securitySummary(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی مشاهده داشبورد امنیتی مجاز نیست.', [], 403);
        }

        $chain = AuditLogger::verifyChain();
        $totalUsers = User::count();
        $activeUsers = User::where('is_active', true)->count();
        $mfaUsers = User::where('mfa_enabled', true)->count();
        $activeSessions = PersonalAccessToken::where('tokenable_type', User::class)->count();
        $failedLogins = AuditLog::where('action', 'auth.login_failed')->where('created_at', '>=', now()->subDay())->count();
        $scopeDenied = AuditLog::where('action', 'scope.denied')->where('created_at', '>=', now()->subDays(7))->count();
        $recentSecurity = AuditLog::query()
            ->with('user:id,name,email')
            ->whereIn('action', ['auth.login_failed', 'auth.mfa_failed', 'scope.denied', 'security.session_revoked', 'user.status_changed', 'role.assigned'])
            ->orderByDesc('id')
            ->limit(10)
            ->get();

        return ApiResponse::success([
            'active_sessions_count' => $activeSessions,
            'active_users_count' => $activeUsers,
            'total_users_count' => $totalUsers,
            'mfa_enabled_users' => $mfaUsers,
            'mfa_coverage_pct' => $totalUsers > 0 ? round(($mfaUsers / $totalUsers) * 100, 1) : 0,
            'failed_logins_24h' => $failedLogins,
            'scope_denied_7d' => $scopeDenied,
            'chain_integrity' => $chain,
            'recent_security_events' => $recentSecurity,
        ]);
    }
}
