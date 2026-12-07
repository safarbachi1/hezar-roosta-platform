<?php

namespace App\Modules\Projects\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\AIProxy\Services\AiGatewayService;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectAiEvaluation;
use App\Modules\Projects\Models\ProjectStatusHistory;
use App\Modules\Projects\Services\ProjectWorkflowService;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class ProjectController extends Controller
{
    public function __construct(
        private readonly ProjectWorkflowService $workflowService,
        private readonly AiGatewayService $aiGateway
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());

        // Prevent explicit BOLA filtering on unauthorized company/province
        if ($companyId = $request->input('company_id')) {
            if (! $scope->isHoldingWide() && ! empty($scope->companyIds) && ! in_array((int) $companyId, $scope->companyIds, true)) {
                AuditLogger::log('scope.denied', $request->user()->id, 'project_list', null, ['company_id' => $companyId], $request, 403);

                return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به پروژه‌های شرکت دیگر مجاز نیست.', [], 403);
            }
        }
        if ($provinceId = $request->input('province_id')) {
            if (! $scope->isHoldingWide() && ! empty($scope->provinceIds) && ! in_array((int) $provinceId, $scope->provinceIds, true)) {
                AuditLogger::log('scope.denied', $request->user()->id, 'project_list', null, ['province_id' => $provinceId], $request, 403);

                return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به پروژه‌های استان دیگر مجاز نیست.', [], 403);
            }
        }

        $query = Project::query()->with(['company:id,name,slug,sector', 'village:id,name,province_id,lat,lng', 'village.province:id,name']);
        $scope->applyProjectScope($query);

        if ($companyId) {
            $query->where('company_id', (int) $companyId);
        }
        if ($provinceId) {
            $query->whereHas('village', fn ($q) => $q->where('province_id', (int) $provinceId));
        }
        if ($villageId = $request->input('village_id')) {
            $query->where('village_id', (int) $villageId);
        }
        if ($sector = $request->input('sector')) {
            $query->where('sector', $sector);
        }
        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }
        if ($q = $request->input('q')) {
            $query->where(function ($sub) use ($q) {
                $sub->where('title', 'like', "%{$q}%")->orWhere('code', 'like', "%{$q}%");
            });
        }

        $projects = $query->orderByDesc('id')->paginate((int) $request->input('per_page', 20));
        $items = collect($projects->items())->map(fn (Project $p) => $this->serializeProject($p, $scope));

        return ApiResponse::success($items, [
            'page' => $projects->currentPage(),
            'per_page' => $projects->perPage(),
            'total' => $projects->total(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ثبت طرح جدید را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'company_id' => ['required', 'integer', 'exists:organizations,id'],
            'village_id' => ['required', 'integer', 'exists:villages,id'],
            'sector' => ['required', 'in:agriculture,livestock,fisheries,tourism'],
            'code' => ['nullable', 'string', 'max:40', 'unique:projects,code'],
            'title' => ['required', 'string', 'max:200'],
            'objectives' => ['required', 'string'],
            'budget_rial' => ['required', 'integer', 'min:1000000'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date', 'after_or_equal:start_date'],
            'manager_id' => ['nullable', 'integer', 'exists:users,id'],
            'executor_id' => ['nullable', 'integer', 'exists:users,id'],
            'supervisor_id' => ['nullable', 'integer', 'exists:users,id'],
            'classification' => ['sometimes', 'in:public,internal,confidential'],
        ]);

        if (! $scope->isHoldingWide() && ! in_array((int) $validated['company_id'], $scope->companyIds, true)) {
            AuditLogger::log('scope.denied', $request->user()->id, 'project', null, ['company_id' => $validated['company_id']], $request, 403);

            return ApiResponse::error('FORBIDDEN_SCOPE', 'ثبت پروژه برای شرکت دیگر خارج از محدوده مجاز شماست.', [], 403);
        }

        $threshold = (int) config('hezar_roosta.governance.holding_budget_threshold_rial', 5000000000);
        $project = Project::create([
            'company_id' => $validated['company_id'],
            'village_id' => $validated['village_id'],
            'sector' => $validated['sector'],
            'code' => $validated['code'] ?? ('PRJ-' . strtoupper(Str::random(6))),
            'title' => $validated['title'],
            'objectives' => $validated['objectives'],
            'budget_rial' => $validated['budget_rial'],
            'spent_rial' => 0,
            'start_date' => $validated['start_date'] ?? null,
            'end_date' => $validated['end_date'] ?? null,
            'manager_id' => $validated['manager_id'] ?? $request->user()->id,
            'executor_id' => $validated['executor_id'] ?? null,
            'supervisor_id' => $validated['supervisor_id'] ?? null,
            'status' => 'draft',
            'progress_pct' => 0,
            'requires_holding_approval' => $validated['budget_rial'] > $threshold,
            'record_version' => 1,
            'classification' => $validated['classification'] ?? 'internal',
            'data_source' => 'company_proposal',
            'recorded_at' => now(),
            'recorded_by' => $request->user()->id,
            'is_demo' => false,
        ]);

        ProjectStatusHistory::create([
            'project_id' => $project->id,
            'from_status' => null,
            'to_status' => 'draft',
            'action' => 'create',
            'actor_id' => $request->user()->id,
            'reason' => 'ایجاد پیش‌نویس طرح',
            'created_at' => now(),
        ]);

        AuditLogger::log('project.created', $request->user()->id, 'project', $project->id, [
            'company_id' => $project->company_id,
            'budget_rial' => $project->budget_rial,
        ], $request, 201);

        return ApiResponse::success($this->serializeProject($project->load(['company', 'village.province']), $scope), [], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $project = Project::with([
            'company',
            'village.province',
            'milestones',
            'reports',
            'discrepancies',
            'aiEvaluations',
            'statusHistories.actor:id,name,username',
        ])->findOrFail($id);

        $scope = AbacScope::forUser($request->user());
        if (! $scope->canAccessProject($project)) {
            AuditLogger::log('scope.denied', $request->user()->id, 'project', $project->id, [], $request, 403);

            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این پروژه خارج از محدوده مجاز شماست.', [], 403);
        }

        return ApiResponse::success($this->serializeProject($project, $scope));
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $project = Project::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($project) || ! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            AuditLogger::log('scope.denied', $request->user()->id, 'project', $project->id, ['action' => 'update'], $request, 403);

            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ویرایش این پروژه را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:200'],
            'objectives' => ['sometimes', 'string'],
            'budget_rial' => ['sometimes', 'integer', 'min:1000000'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'executor_id' => ['nullable', 'integer', 'exists:users,id'],
            'supervisor_id' => ['nullable', 'integer', 'exists:users,id'],
            'classification' => ['sometimes', 'in:public,internal,confidential'],
            'expected_version' => ['nullable', 'integer'],
        ]);

        if (isset($validated['expected_version']) && (int) $validated['expected_version'] !== $project->record_version) {
            return ApiResponse::error('VERSION_CONFLICT', 'نسخه رکورد پروژه تغییر کرده است.', [
                'expected_version' => (int) $validated['expected_version'],
                'actual_version' => $project->record_version,
            ], 409);
        }

        $updates = collect($validated)->except('expected_version')->toArray();
        if (isset($updates['budget_rial'])) {
            $threshold = (int) config('hezar_roosta.governance.holding_budget_threshold_rial', 5000000000);
            $updates['requires_holding_approval'] = $updates['budget_rial'] > $threshold;
        }
        $updates['record_version'] = $project->record_version + 1;

        $project->update($updates);
        AuditLogger::log('project.updated', $request->user()->id, 'project', $project->id, ['record_version' => $project->record_version], $request, 200);

        return ApiResponse::success($this->serializeProject($project->fresh(['company', 'village.province']), $scope));
    }

    public function transition(Request $request, int $id): JsonResponse
    {
        $project = Project::with('village')->findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($project)) {
            AuditLogger::log('scope.denied', $request->user()->id, 'project', $project->id, ['action' => 'transition'], $request, 403);

            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این پروژه مجاز نیست.', [], 403);
        }

        $validated = $request->validate([
            'action' => ['required', 'string'],
            'reason' => ['nullable', 'string', 'max:1000'],
        ]);

        if (in_array($validated['action'], ['reject', 'request_revision'], true) && empty($validated['reason'])) {
            return ApiResponse::error('VALIDATION_ERROR', 'ثبت دلیل برای رد یا درخواست اصلاحیه الزامی است.', ['reason' => ['الزامی']], 422);
        }

        $result = $this->workflowService->transition(
            $project,
            $validated['action'],
            $request->user(),
            $scope,
            $validated['reason'] ?? null,
            $request
        );

        if (! $result['ok']) {
            return ApiResponse::error($result['code'], $result['message'], [], $result['status']);
        }

        return ApiResponse::success($this->serializeProject($result['project'], $scope));
    }

    public function aiEvaluate(Request $request, int $id): JsonResponse
    {
        $project = Project::with('village.province')->findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این پروژه مجاز نیست.', [], 403);
        }

        $eval = $this->aiGateway->evaluateProject($project, $scope);
        $nextVersion = ((int) ProjectAiEvaluation::where('project_id', $project->id)->max('version')) + 1;

        $record = ProjectAiEvaluation::create([
            'project_id' => $project->id,
            'version' => $nextVersion,
            'score' => $eval['score'] ?? 0,
            'confidence' => $eval['confidence'] ?? 0.7,
            'suitability_breakdown' => $eval['suitability_breakdown'] ?? [],
            'strengths' => $eval['strengths'] ?? [],
            'weaknesses' => $eval['weaknesses'] ?? [],
            'risks' => $eval['risks'] ?? [],
            'recommendations' => $eval['recommendations'] ?? [],
            'sources' => $eval['sources'] ?? [],
            'uncertainty_warning' => $eval['uncertainty_warning'] ?? null,
            'requested_by' => $request->user()->id,
            'is_demo' => false,
        ]);

        AuditLogger::log('project.ai_evaluated', $request->user()->id, 'project', $project->id, [
            'version' => $nextVersion,
            'score' => $record->score,
        ], $request, 200);

        return ApiResponse::success($record);
    }

    private function serializeProject(Project $project, AbacScope $scope): array
    {
        $data = $project->toArray();
        if (! $scope->canViewFinancials()) {
            unset($data['budget_rial'], $data['spent_rial']);
        }

        return $data;
    }
}
