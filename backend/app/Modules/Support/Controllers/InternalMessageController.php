<?php

namespace App\Modules\Support\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Support\Models\InternalMessage;
use App\Modules\Support\Models\NotificationItem;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InternalMessageController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = AbacScope::forUser($user);
        $box = $request->input('box', 'all'); // inbox | sent | broadcasts | all

        $query = InternalMessage::query()
            ->with([
                'sender:id,name,username,email',
                'recipient:id,name,username,email',
                'organization:id,name',
                'village:id,name',
                'project:id,code,title',
            ])
            ->orderByDesc('id');

        if ($box === 'sent') {
            $query->where('sender_id', $user->id);
        } elseif ($box === 'broadcasts') {
            $query->where('is_broadcast', true);
            $this->applyBroadcastVisibility($query, $user, $scope);
        } elseif ($box === 'inbox') {
            $query->where(function ($q) use ($user, $scope) {
                $q->where('recipient_id', $user->id);
                $q->orWhere(function ($bq) use ($user, $scope) {
                    $bq->where('is_broadcast', true);
                    $this->applyBroadcastVisibility($bq, $user, $scope);
                });
            });
        } else {
            $query->where(function ($q) use ($user, $scope) {
                $q->where('sender_id', $user->id)
                    ->orWhere('recipient_id', $user->id)
                    ->orWhere(function ($bq) use ($user, $scope) {
                        $bq->where('is_broadcast', true);
                        $this->applyBroadcastVisibility($bq, $user, $scope);
                    });
            });
        }

        $messages = $query->paginate((int) $request->input('per_page', 30));

        return ApiResponse::success($messages->items(), [
            'page' => $messages->currentPage(),
            'total' => $messages->total(),
            'unread_count' => InternalMessage::where('recipient_id', $user->id)->whereNull('read_at')->count(),
        ]);
    }

    public function recipients(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $query = User::query()
            ->where('is_active', true)
            ->with(['roleAssignments' => fn ($q) => $q->where('is_active', true)->with(['role:id,name,display_name', 'company:id,name', 'village:id,name'])]);

        if (! $scope->isHoldingWide() && ! empty($scope->companyIds)) {
            $companyIds = $scope->companyIds;
            $query->where(function ($q) use ($companyIds) {
                $q->whereHas('roleAssignments', fn ($rq) => $rq->whereIn('company_id', $companyIds))
                    ->orWhereHas('roleAssignments.role', fn ($rq) => $rq->whereIn('name', ['holding_admin', 'holding_exec', 'supervisor', 'support_agent']));
            });
        }

        $users = $query->orderBy('name')->get(['id', 'name', 'username', 'email']);

        return ApiResponse::success($users);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = AbacScope::forUser($user);

        $validated = $request->validate([
            'recipient_id' => ['nullable', 'integer', 'exists:users,id'],
            'organization_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'target_role' => ['nullable', 'string', 'max:64'],
            'village_id' => ['nullable', 'integer', 'exists:villages,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'parent_id' => ['nullable', 'integer', 'exists:internal_messages,id'],
            'subject' => ['required', 'string', 'max:200'],
            'body' => ['required', 'string', 'min:2', 'max:4000'],
            'priority' => ['nullable', 'in:normal,high,urgent'],
            'is_broadcast' => ['boolean'],
        ]);

        $isBroadcast = (bool) ($validated['is_broadcast'] ?? false);
        if ($isBroadcast && ! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'support_agent'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ارسال پیام همگانی فقط برای مدیران یا پشتیبانی مجاز است.', [], 403);
        }

        if (! $isBroadcast && empty($validated['recipient_id'])) {
            return ApiResponse::error('VALIDATION_ERROR', 'گیرنده پیام مشخص نشده است.', ['recipient_id' => ['انتخاب گیرنده الزامی است.']], 422);
        }

        $message = InternalMessage::create([
            'sender_id' => $user->id,
            'recipient_id' => $isBroadcast ? null : ($validated['recipient_id'] ?? null),
            'organization_id' => $validated['organization_id'] ?? null,
            'target_role' => $validated['target_role'] ?? null,
            'village_id' => $validated['village_id'] ?? null,
            'project_id' => $validated['project_id'] ?? null,
            'parent_id' => $validated['parent_id'] ?? null,
            'subject' => $validated['subject'],
            'body' => $validated['body'],
            'priority' => $validated['priority'] ?? 'normal',
            'is_broadcast' => $isBroadcast,
            'is_demo' => false,
        ]);

        // Fan out NotificationItem alert to recipients
        $recipientIds = $this->resolveRecipientIds($message, $user->id);
        foreach ($recipientIds as $rid) {
            NotificationItem::create([
                'user_id' => $rid,
                'type' => $isBroadcast ? 'broadcast_message' : 'internal_message',
                'title' => ($isBroadcast ? 'اطلاعیه سازمانی: ' : 'پیام داخلی: ') . $message->subject,
                'body' => mb_substr($message->body, 0, 200),
                'entity_type' => 'internal_message',
                'entity_id' => $message->id,
                'status' => 'unread',
            ]);
        }

        AuditLogger::log('message.sent', $user->id, 'internal_message', $message->id, [
            'is_broadcast' => $isBroadcast,
            'recipients_notified' => count($recipientIds),
        ], $request, 201);

        return ApiResponse::success(
            $message->load(['sender:id,name,username,email', 'recipient:id,name,username,email', 'organization:id,name']),
            ['recipients_notified' => count($recipientIds)],
            201
        );
    }

    public function markRead(Request $request, int $id): JsonResponse
    {
        $user = $request->user();
        $message = InternalMessage::findOrFail($id);
        $scope = AbacScope::forUser($user);

        $isRecipient = $message->recipient_id === $user->id;
        $canReadBroadcast = $message->is_broadcast && ($scope->isHoldingWide() || in_array($message->target_role, $scope->roles, true) || empty($message->target_role));

        if (! $isRecipient && ! $canReadBroadcast && $message->sender_id !== $user->id) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این پیام مجاز نیست.', [], 403);
        }

        if ($isRecipient && $message->read_at === null) {
            $message->update(['read_at' => now()]);
        }

        return ApiResponse::success($message->fresh());
    }

    private function applyBroadcastVisibility($query, User $user, AbacScope $scope): void
    {
        if ($scope->isHoldingWide()) {
            return;
        }
        $query->where(function ($q) use ($scope) {
            $q->whereNull('target_role')->orWhereIn('target_role', $scope->roles);
        })->where(function ($q) use ($scope) {
            $q->whereNull('organization_id');
            if (! empty($scope->companyIds)) {
                $q->orWhereIn('organization_id', $scope->companyIds);
            }
        });
    }

    private function resolveRecipientIds(InternalMessage $message, int $senderId): array
    {
        if (! $message->is_broadcast && $message->recipient_id) {
            return [$message->recipient_id];
        }

        $q = User::query()->where('is_active', true)->where('id', '!=', $senderId);
        if ($message->target_role) {
            $role = $message->target_role;
            $q->whereHas('roleAssignments', fn ($rq) => $rq->where('is_active', true)->whereHas('role', fn ($rr) => $rr->where('name', $role)));
        }
        if ($message->organization_id) {
            $orgId = $message->organization_id;
            $q->whereHas('roleAssignments', fn ($rq) => $rq->where('is_active', true)->where('company_id', $orgId));
        }

        return $q->pluck('id')->all();
    }
}
