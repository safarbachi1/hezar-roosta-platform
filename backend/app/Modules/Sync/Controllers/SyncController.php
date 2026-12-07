<?php

namespace App\Modules\Sync\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectMilestone;
use App\Modules\Projects\Models\ProjectReport;
use App\Modules\Sync\Models\SyncConflict;
use App\Modules\Sync\Services\OfflineSyncService;
use App\Modules\Villages\Models\ScoringCriterion;
use App\Modules\Villages\Models\Village;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SyncController extends Controller
{
    public function __construct(private readonly OfflineSyncService $syncService)
    {
    }

    public function bootstrap(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());

        $villageQuery = Village::query()->with('province:id,name,code');
        $scope->applyVillageScope($villageQuery);
        $villages = $villageQuery->get();

        $projectQuery = Project::query()->with('village:id,name,province_id');
        $scope->applyProjectScope($projectQuery);
        $projects = $projectQuery->get();

        $milestones = ProjectMilestone::whereIn('project_id', $projects->pluck('id'))->get();
        $criteria = ScoringCriterion::where('is_active', true)->get();

        return ApiResponse::success([
            'server_time' => now()->toIso8601String(),
            'villages' => $villages,
            'projects' => $projects,
            'milestones' => $milestones,
            'scoring_criteria' => $criteria,
        ]);
    }

    public function push(Request $request): JsonResponse
    {
        $idempotencyKey = trim((string) $request->header('Idempotency-Key', ''));
        if ($idempotencyKey === '') {
            return ApiResponse::error(
                'IDEMPOTENCY_KEY_REQUIRED',
                'هدر Idempotency-Key برای همگام‌سازی آفلاین الزامی است.',
                [],
                422
            );
        }

        $validated = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.client_uuid' => ['required', 'string', 'max:64'],
            'items.*.entity_type' => ['required', 'in:project_report'],
            'items.*.entity_id' => ['nullable', 'integer'],
            'items.*.expected_version' => ['required', 'integer', 'min:1'],
            'items.*.payload' => ['required', 'array'],
            'items.*.gps_lat' => ['nullable', 'numeric', 'between:-90,90'],
            'items.*.gps_lng' => ['nullable', 'numeric', 'between:-180,180'],
            'items.*.captured_at' => ['nullable', 'date'],
        ]);

        $scope = AbacScope::forUser($request->user());
        $result = $this->syncService->push(
            $validated['items'],
            $idempotencyKey,
            $request->user(),
            $scope,
            $request
        );

        if (! empty($result['forbidden'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', $result['message'], [], 403);
        }

        if ($result['status'] === 409) {
            return response()->json([
                'success' => false,
                'data' => $result['payload'],
                'error' => [
                    'code' => 'VERSION_CONFLICT',
                    'message' => 'تعارض نسخه در همگام‌سازی شناسایی و بدون بازنویسی خاموش ثبت شد.',
                    'details' => ['conflicts' => $result['payload']['conflicts']],
                ],
            ], 409);
        }

        return ApiResponse::success($result['payload']);
    }

    public function conflicts(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $query = SyncConflict::query()->with('user:id,name,username')->orderByDesc('id');

        if (! $scope->isHoldingWide()) {
            $projectIds = Project::query()->tap(fn ($q) => $scope->applyProjectScope($q))->pluck('id');
            $query->where(function ($sub) use ($request, $projectIds) {
                $sub->where('user_id', $request->user()->id)
                    ->orWhereIn('entity_id', $projectIds);
            });
        }

        return ApiResponse::success($query->get());
    }

    public function resolveConflict(Request $request, int $id): JsonResponse
    {
        $conflict = SyncConflict::findOrFail($id);
        $user = $request->user();
        $scope = AbacScope::forUser($user);

        if (! $scope->hasRole(['supervisor', 'company_ceo', 'holding_exec', 'holding_admin'])) {
            return ApiResponse::error('FORBIDDEN_ROLE', 'حل تعارض همگام‌سازی فقط توسط ناظر یا مدیر مجاز است.', [], 403);
        }

        if ($conflict->user_id === $user->id && $scope->hasRole('executor') && ! $scope->hasRole(['holding_admin', 'holding_exec', 'supervisor'])) {
            return ApiResponse::error('SOD_VIOLATION', 'مجری نمی‌تواند تعارض ثبت‌شده توسط خود را یک‌طرفه حل کند.', [], 403);
        }

        $validated = $request->validate([
            'resolution' => ['required', 'in:accepted_client,kept_server,merged'],
            'resolution_notes' => ['nullable', 'string'],
        ]);

        if (in_array($validated['resolution'], ['accepted_client', 'merged'], true) && $conflict->entity_type === 'project_report') {
            $payload = $conflict->client_payload;
            if (! ProjectReport::where('client_uuid', $conflict->client_uuid)->exists()) {
                ProjectReport::create([
                    'project_id' => $conflict->entity_id,
                    'submitted_by' => $conflict->user_id,
                    'report_type' => $payload['report_type'] ?? 'daily',
                    'summary' => (string) ($payload['summary'] ?? 'گزارش حل تعارض'),
                    'physical_progress' => (float) ($payload['physical_progress'] ?? 0),
                    'financial_spent' => (int) ($payload['financial_spent'] ?? 0),
                    'gps_lat' => $payload['gps_lat'] ?? null,
                    'gps_lng' => $payload['gps_lng'] ?? null,
                    'inspection_status' => 'pending',
                    'client_uuid' => $conflict->client_uuid,
                    'record_version' => 1,
                    'recorded_at' => $payload['captured_at'] ?? now(),
                    'is_demo' => false,
                ]);
            }
        }

        $conflict->update([
            'status' => $validated['resolution'],
            'resolved_by' => $user->id,
            'resolved_at' => now(),
            'resolution_notes' => $validated['resolution_notes'] ?? null,
        ]);

        AuditLogger::log('sync.conflict_resolved', $user->id, 'sync_conflict', $conflict->id, [
            'resolution' => $validated['resolution'],
        ], $request, 200);

        return ApiResponse::success($conflict->fresh());
    }
}
