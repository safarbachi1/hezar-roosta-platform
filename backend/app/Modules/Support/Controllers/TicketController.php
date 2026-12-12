<?php

namespace App\Modules\Support\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Support\Models\NotificationItem;
use App\Modules\Support\Models\Ticket;
use App\Modules\Support\Models\TicketMessage;
use App\Modules\Support\Services\SlaService;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\SmsGatewayService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class TicketController extends Controller
{
    public function __construct(private readonly SlaService $slaService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $query = Ticket::query()->with(['creator:id,name,username', 'assignee:id,name,username', 'company:id,name']);
        $scope->applyTicketScope($query);

        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }
        if ($priority = $request->input('priority')) {
            $query->where('priority', $priority);
        }

        $tickets = $query->orderByDesc('id')->paginate((int) $request->input('per_page', 20));

        return ApiResponse::success($tickets->items(), [
            'page' => $tickets->currentPage(),
            'per_page' => $tickets->perPage(),
            'total' => $tickets->total(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'company_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'province_id' => ['nullable', 'integer', 'exists:provinces,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'category' => ['required', 'in:technical,financial,governance,field,complaint'],
            'priority' => ['required', 'in:urgent,normal,suggestion'],
            'subject' => ['required', 'string', 'max:200'],
            'description' => ['required', 'string'],
        ]);

        $scope = AbacScope::forUser($request->user());
        $companyId = $validated['company_id'] ?? ($scope->companyIds[0] ?? null);
        $provinceId = $validated['province_id'] ?? ($scope->provinceIds[0] ?? null);

        $slaDeadline = $this->slaService->deadlineForPriority($validated['priority']);

        $ticket = Ticket::create([
            'ticket_code' => 'TKT-' . date('Y') . '-' . strtoupper(Str::random(5)),
            'created_by' => $request->user()->id,
            'company_id' => $companyId,
            'province_id' => $provinceId,
            'project_id' => $validated['project_id'] ?? null,
            'category' => $validated['category'],
            'priority' => $validated['priority'],
            'subject' => $validated['subject'],
            'description' => $validated['description'],
            'status' => 'open',
            'sla_deadline' => $slaDeadline,
            'is_demo' => false,
        ]);

        AuditLogger::log('ticket.created', $request->user()->id, 'ticket', $ticket->id, [
            'priority' => $ticket->priority,
            'sla_deadline' => $slaDeadline->toIso8601String(),
        ], $request, 201);

        if ($request->user()->phone) {
            app(SmsGatewayService::class)->sendSms(
                $request->user()->phone,
                "تیکت پشتیبانی شما با کد رهگیری #{$ticket->id} در سامانه طرح هزار روستا ثبت شد."
            );
        }

        return ApiResponse::success($ticket, [], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $ticket = Ticket::with(['creator:id,name,username', 'assignee:id,name,username', 'messages.sender:id,name,username'])->findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessTicket($ticket)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این تیکت خارج از محدوده شماست.', [], 403);
        }

        // Automatically mark unread ticket notifications for this user as read when opening the ticket
        \App\Modules\Support\Models\NotificationItem::where('user_id', $request->user()->id)
            ->where('status', 'unread')
            ->where('entity_type', 'ticket')
            ->where('entity_id', $ticket->id)
            ->update([
                'status' => 'read',
                'read_at' => now(),
            ]);

        return ApiResponse::success($ticket);
    }

    public function assign(Request $request, int $id): JsonResponse
    {
        $ticket = Ticket::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessTicket($ticket) || ! $scope->hasRole(['holding_admin', 'holding_exec', 'support_agent', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ارجاع تیکت را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'assignee_id' => ['required', 'integer', 'exists:users,id'],
            'company_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'sla_deadline' => ['nullable', 'date'],
        ]);

        $deadline = isset($validated['sla_deadline'])
            ? \Carbon\Carbon::parse($validated['sla_deadline'])
            : ($ticket->sla_deadline ?? $this->slaService->deadlineForPriority($ticket->priority));

        $ticket->update([
            'assignee_id' => $validated['assignee_id'],
            'company_id' => $validated['company_id'] ?? $ticket->company_id,
            'sla_deadline' => $deadline,
            'status' => 'assigned',
        ]);

        NotificationItem::create([
            'user_id' => $validated['assignee_id'],
            'assignee_id' => $validated['assignee_id'],
            'type' => 'ticket_assigned',
            'title' => "تیکت جدید ارجاع شد: {$ticket->ticket_code}",
            'body' => $ticket->subject,
            'entity_type' => 'ticket',
            'entity_id' => (string) $ticket->id,
            'sla_deadline' => $deadline,
            'status' => 'unread',
            'is_demo' => false,
        ]);

        AuditLogger::log('ticket.assigned', $request->user()->id, 'ticket', $ticket->id, [
            'assignee_id' => $validated['assignee_id'],
        ], $request, 200);

        return ApiResponse::success($ticket->fresh(['assignee:id,name,username']));
    }

    public function addMessage(Request $request, int $id): JsonResponse
    {
        $ticket = Ticket::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessTicket($ticket)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به ارسال پیام در این تیکت مجاز نیست.', [], 403);
        }

        $validated = $request->validate([
            'body' => ['required', 'string', 'min:1'],
            'is_internal' => ['sometimes', 'boolean'],
        ]);

        $msg = TicketMessage::create([
            'ticket_id' => $ticket->id,
            'sender_id' => $request->user()->id,
            'body' => $validated['body'],
            'is_internal' => (bool) ($validated['is_internal'] ?? false),
            'is_demo' => false,
        ]);

        if ($ticket->first_response_at === null && $request->user()->id !== $ticket->created_by) {
            $ticket->update([
                'first_response_at' => now(),
                'status' => $ticket->status === 'open' ? 'in_progress' : $ticket->status,
            ]);
        }

        if ($request->user()->id !== $ticket->created_by && ! ($validated['is_internal'] ?? false)) {
            $creatorPhone = $ticket->creator?->phone;
            if ($creatorPhone) {
                app(SmsGatewayService::class)->sendSms(
                    $creatorPhone,
                    "پاسخ جدید برای تیکت #{$ticket->id} («{$ticket->subject}») در سامانه طرح هزار روستا ثبت شد."
                );
            }
        }

        return ApiResponse::success($msg->load('sender:id,name,username'), [], 201);
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $ticket = Ticket::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessTicket($ticket)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به تغییر وضعیت این تیکت مجاز نیست.', [], 403);
        }

        $validated = $request->validate([
            'status' => ['required', 'in:open,assigned,in_progress,resolved,closed'],
        ]);

        $updates = ['status' => $validated['status']];
        if (in_array($validated['status'], ['resolved', 'closed'], true) && $ticket->resolved_at === null) {
            $updates['resolved_at'] = now();
        }

        $ticket->update($updates);
        AuditLogger::log('ticket.status_updated', $request->user()->id, 'ticket', $ticket->id, $updates, $request, 200);

        return ApiResponse::success($ticket->fresh());
    }

    public function slaMetrics(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $query = Ticket::query();
        $scope->applyTicketScope($query);
        $tickets = $query->get();

        $now = now();
        $overdue = $tickets->filter(function (Ticket $t) use ($now) {
            if (! $t->sla_deadline) {
                return false;
            }
            if ($t->resolved_at) {
                return $t->resolved_at->gt($t->sla_deadline);
            }

            return $now->gt($t->sla_deadline) && ! in_array($t->status, ['resolved', 'closed'], true);
        })->count();

        $resolved = $tickets->whereNotNull('resolved_at');
        $avgHours = $resolved->count() > 0
            ? round($resolved->avg(fn (Ticket $t) => $t->created_at->diffInMinutes($t->resolved_at) / 60), 2)
            : 0.0;

        $total = $tickets->count();

        return ApiResponse::success([
            'total_tickets' => $total,
            'open_tickets' => $tickets->whereIn('status', ['open', 'assigned', 'in_progress'])->count(),
            'resolved_tickets' => $resolved->count(),
            'overdue_tickets' => $overdue,
            'on_time_rate_pct' => $total > 0 ? round((($total - $overdue) / $total) * 100, 2) : 100.0,
            'avg_resolution_hours' => $avgHours,
        ]);
    }
}
