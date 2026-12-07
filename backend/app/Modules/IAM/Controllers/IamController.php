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
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class IamController extends Controller
{
    public function organizations(): JsonResponse
    {
        $orgs = Organization::query()
            ->orderBy('id')
            ->get();

        return ApiResponse::success($orgs, ['total' => $orgs->count()]);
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

        $query = User::query()->with(['roleAssignments.role', 'roleAssignments.company', 'roleAssignments.province']);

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
        foreach ($validated['assignments'] as $item) {
            $role = Role::where('name', $item['role'])->firstOrFail();
            $created[] = UserRoleAssignment::create([
                'user_id' => $targetUser->id,
                'role_id' => $role->id,
                'company_id' => $item['company_id'] ?? null,
                'province_id' => $item['province_id'] ?? null,
                'village_id' => $item['village_id'] ?? null,
                'project_id' => $item['project_id'] ?? null,
                'delegated_by' => $item['delegated_by'] ?? $request->user()->id,
                'delegation_reason' => $item['delegation_reason'] ?? null,
                'valid_from' => $item['valid_from'] ?? null,
                'valid_until' => $item['valid_until'] ?? null,
                'is_active' => true,
                'is_demo' => false,
            ]);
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
}
