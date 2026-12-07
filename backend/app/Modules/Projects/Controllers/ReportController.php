<?php

namespace App\Modules\Projects\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectReport;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use App\Support\FileSecurityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ReportController extends Controller
{
    public function __construct(private readonly FileSecurityService $fileSecurity)
    {
    }

    public function index(Request $request, int $id): JsonResponse
    {
        $project = Project::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به گزارش‌های این پروژه مجاز نیست.', [], 403);
        }

        $reports = $project->reports()
            ->with(['submitter:id,name,username', 'inspector:id,name,username'])
            ->orderByDesc('id')
            ->get();

        return ApiResponse::success($reports);
    }

    public function store(Request $request, int $id): JsonResponse
    {
        $project = Project::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ثبت گزارش برای پروژه خارج از محدوده مجاز نیست.', [], 403);
        }

        $validated = $request->validate([
            'milestone_id' => ['nullable', 'integer', 'exists:project_milestones,id'],
            'report_type' => ['sometimes', 'in:daily,periodic,milestone,final'],
            'summary' => ['required', 'string', 'min:3'],
            'physical_progress' => ['required', 'numeric', 'between:0,100'],
            'financial_spent' => ['required', 'integer', 'min:0'],
            'gps_lat' => ['nullable', 'numeric', 'between:-90,90'],
            'gps_lng' => ['nullable', 'numeric', 'between:-180,180'],
            'client_uuid' => ['nullable', 'string', 'max:64'],
            'attachments' => ['nullable', 'array'],
            'attachment_files' => ['nullable', 'array'],
            'attachment_files.*' => ['file'],
        ]);

        if (! empty($validated['client_uuid'])) {
            $existing = ProjectReport::where('client_uuid', $validated['client_uuid'])->first();
            if ($existing) {
                return ApiResponse::success($existing, ['duplicate_ignored' => true]);
            }
        }

        $attachmentIds = $validated['attachments'] ?? [];
        if ($request->hasFile('attachment_files')) {
            foreach ($request->file('attachment_files') as $file) {
                $stored = $this->fileSecurity->store($file, $request->user()->id, 'project_report', $project->id, $project->classification);
                $attachmentIds[] = $stored->uuid;
            }
        }

        $report = ProjectReport::create([
            'project_id' => $project->id,
            'milestone_id' => $validated['milestone_id'] ?? null,
            'submitted_by' => $request->user()->id,
            'report_type' => $validated['report_type'] ?? 'periodic',
            'summary' => $validated['summary'],
            'physical_progress' => $validated['physical_progress'],
            'financial_spent' => $validated['financial_spent'],
            'gps_lat' => $validated['gps_lat'] ?? null,
            'gps_lng' => $validated['gps_lng'] ?? null,
            'attachments' => $attachmentIds,
            'inspection_status' => 'pending',
            'client_uuid' => $validated['client_uuid'] ?? null,
            'record_version' => 1,
            'recorded_at' => now(),
            'is_demo' => false,
        ]);

        AuditLogger::log('report.submitted', $request->user()->id, 'project_report', $report->id, [
            'project_id' => $project->id,
            'physical_progress' => $report->physical_progress,
        ], $request, 201);

        return ApiResponse::success($report, [], 201);
    }

    public function inspect(Request $request, int $id): JsonResponse
    {
        $report = ProjectReport::with('project')->findOrFail($id);
        $project = $report->project;
        $user = $request->user();
        $scope = AbacScope::forUser($user);

        if (! $scope->canAccessProject($project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به بازرسی این گزارش مجاز نیست.', [], 403);
        }

        // Separation of Duties (SoD): submitter or project executor cannot inspect/approve own report
        if ($report->submitted_by === $user->id || $project->executor_id === $user->id) {
            AuditLogger::log('sod.violation', $user->id, 'project_report', $report->id, ['action' => 'inspect'], $request, 403);

            return ApiResponse::error(
                'SOD_VIOLATION',
                'نقض تفکیک وظایف: مجری یا ثبت‌کننده گزارش نمی‌تواند گزارش خود را تأیید یا بازرسی کند.',
                [],
                403
            );
        }

        if (! $scope->hasRole(['supervisor', 'holding_exec', 'holding_admin', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_ROLE', 'فقط ناظر یا مرجع مجاز می‌تواند گزارش را بازرسی کند.', [], 403);
        }

        $validated = $request->validate([
            'decision' => ['required', 'in:approved,rejected,discrepancy,revision_requested'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $report->update([
            'inspection_status' => $validated['decision'],
            'inspector_id' => $user->id,
            'inspector_notes' => $validated['notes'] ?? null,
            'inspected_at' => now(),
            'record_version' => $report->record_version + 1,
        ]);

        if ($validated['decision'] === 'approved') {
            $project->update([
                'progress_pct' => max((float) $project->progress_pct, (float) $report->physical_progress),
                'spent_rial' => $project->spent_rial + (int) $report->financial_spent,
                'record_version' => $project->record_version + 1,
            ]);
        }

        AuditLogger::log('report.inspected', $user->id, 'project_report', $report->id, [
            'project_id' => $project->id,
            'decision' => $validated['decision'],
        ], $request, 200);

        return ApiResponse::success($report->fresh(['inspector:id,name,username', 'project']));
    }
}
