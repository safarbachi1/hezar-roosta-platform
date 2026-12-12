<?php

namespace App\Modules\Support\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Support\Models\NotificationItem;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $items = NotificationItem::query()
            ->where('user_id', $request->user()->id)
            ->orderByDesc('id')
            ->paginate((int) $request->input('per_page', 30));

        return ApiResponse::success($items->items(), [
            'page' => $items->currentPage(),
            'total' => $items->total(),
            'unread_count' => NotificationItem::where('user_id', $request->user()->id)->where('status', 'unread')->count(),
        ]);
    }

    public function markRead(Request $request, int $id): JsonResponse
    {
        $item = NotificationItem::findOrFail($id);
        if ($item->user_id !== $request->user()->id) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'امکان تغییر اعلان کاربر دیگر وجود ندارد.', [], 403);
        }

        $item->update([
            'status' => 'read',
            'read_at' => now(),
        ]);

        return ApiResponse::success($item->fresh(), [
            'unread_count' => NotificationItem::where('user_id', $request->user()->id)->where('status', 'unread')->count(),
        ]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        NotificationItem::where('user_id', $request->user()->id)
            ->where('status', 'unread')
            ->update([
                'status' => 'read',
                'read_at' => now(),
            ]);

        return ApiResponse::success(['ok' => true], [
            'unread_count' => 0,
        ]);
    }

    public function broadcast(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'support_agent'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط مدیران یا تیم پشتیبانی مجاز به ارسال اعلان همگانی هستند.', [], 403);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'body' => ['required', 'string', 'max:2000'],
            'type' => ['nullable', 'string', 'max:60'],
            'target_role' => ['nullable', 'string', 'max:64'],
            'company_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'province_id' => ['nullable', 'integer', 'exists:provinces,id'],
        ]);

        if (! $scope->isHoldingWide() && ! empty($validated['company_id']) && ! in_array((int) $validated['company_id'], $scope->companyIds, true)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ارسال اعلان برای شرکت خارج از محدوده مجاز نیست.', [], 403);
        }

        $userQuery = User::query()->where('is_active', true);
        if (! empty($validated['target_role'])) {
            $role = $validated['target_role'];
            $userQuery->whereHas('roleAssignments', fn ($q) => $q->where('is_active', true)->whereHas('role', fn ($r) => $r->where('name', $role)));
        }
        if (! empty($validated['company_id'])) {
            $cid = (int) $validated['company_id'];
            $userQuery->whereHas('roleAssignments', fn ($q) => $q->where('is_active', true)->where('company_id', $cid));
        } elseif (! $scope->isHoldingWide() && ! empty($scope->companyIds)) {
            $cids = $scope->companyIds;
            $userQuery->whereHas('roleAssignments', fn ($q) => $q->where('is_active', true)->whereIn('company_id', $cids));
        }
        if (! empty($validated['province_id'])) {
            $pid = (int) $validated['province_id'];
            $userQuery->whereHas('roleAssignments', fn ($q) => $q->where('is_active', true)->where('province_id', $pid));
        }

        $recipientIds = $userQuery->pluck('id')->all();
        foreach ($recipientIds as $rid) {
            NotificationItem::create([
                'user_id' => $rid,
                'type' => $validated['type'] ?? 'system_announcement',
                'title' => $validated['title'],
                'body' => $validated['body'],
                'entity_type' => 'announcement',
                'entity_id' => null,
                'status' => 'unread',
            ]);
        }

        AuditLogger::log('notification.broadcast', $request->user()->id, 'notification', null, [
            'recipients_count' => count($recipientIds),
            'target_role' => $validated['target_role'] ?? 'all',
        ], $request, 201);

        return ApiResponse::success([
            'recipients_count' => count($recipientIds),
            'title' => $validated['title'],
        ], [], 201);
    }
}
