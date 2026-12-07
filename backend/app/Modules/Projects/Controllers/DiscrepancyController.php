<?php

namespace App\Modules\Projects\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectDiscrepancy;
use App\Modules\Support\Models\NotificationItem;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DiscrepancyController extends Controller
{
    public function store(Request $request, int $id): JsonResponse
    {
        $project = Project::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($project) || ! $scope->hasRole(['supervisor', 'holding_exec', 'holding_admin', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ثبت مغایرت برای این پروژه را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'report_id' => ['nullable', 'integer', 'exists:project_reports,id'],
            'assignee_id' => ['required', 'integer', 'exists:users,id'],
            'severity' => ['required', 'in:low,medium,high,critical'],
            'title' => ['required', 'string', 'max:200'],
            'description' => ['required', 'string'],
            'due_date' => ['required', 'date'],
        ]);

        $discrepancy = ProjectDiscrepancy::create([
            'project_id' => $project->id,
            'report_id' => $validated['report_id'] ?? null,
            'reported_by' => $request->user()->id,
            'assignee_id' => $validated['assignee_id'],
            'severity' => $validated['severity'],
            'title' => $validated['title'],
            'description' => $validated['description'],
            'status' => 'open',
            'due_date' => $validated['due_date'],
            'is_demo' => false,
        ]);

        NotificationItem::create([
            'user_id' => $validated['assignee_id'],
            'assignee_id' => $validated['assignee_id'],
            'type' => 'discrepancy_assigned',
            'title' => "مغایرت جدید در پروژه {$project->title}",
            'body' => $validated['title'],
            'entity_type' => 'project_discrepancy',
            'entity_id' => (string) $discrepancy->id,
            'sla_deadline' => $validated['due_date'],
            'status' => 'unread',
            'is_demo' => false,
        ]);

        AuditLogger::log('discrepancy.created', $request->user()->id, 'project_discrepancy', $discrepancy->id, [
            'project_id' => $project->id,
            'assignee_id' => $validated['assignee_id'],
            'severity' => $validated['severity'],
        ], $request, 201);

        return ApiResponse::success($discrepancy->load(['assignee:id,name,username']), [], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $discrepancy = ProjectDiscrepancy::with('project')->findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($discrepancy->project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این مغایرت مجاز نیست.', [], 403);
        }

        $validated = $request->validate([
            'status' => ['required', 'in:open,in_progress,resolved,verified'],
            'resolution_notes' => ['nullable', 'string'],
        ]);

        // Only supervisor/holding/ceo can mark verified (SoD)
        if ($validated['status'] === 'verified' && $discrepancy->assignee_id === $request->user()->id) {
            return ApiResponse::error('SOD_VIOLATION', 'مسئول رفع مغایرت نمی‌تواند رفع آن را تأیید نهایی کند.', [], 403);
        }

        if (in_array($validated['status'], ['resolved', 'verified'], true)) {
            $validated['resolved_at'] = now();
        }

        $discrepancy->update($validated);
        AuditLogger::log('discrepancy.updated', $request->user()->id, 'project_discrepancy', $discrepancy->id, [
            'status' => $validated['status'],
        ], $request, 200);

        return ApiResponse::success($discrepancy->fresh());
    }
}
