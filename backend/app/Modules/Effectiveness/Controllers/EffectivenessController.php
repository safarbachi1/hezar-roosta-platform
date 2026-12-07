<?php

namespace App\Modules\Effectiveness\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Effectiveness\Models\EffectivenessBaseline;
use App\Modules\Effectiveness\Models\EffectivenessEvaluation;
use App\Modules\Projects\Models\Project;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EffectivenessController extends Controller
{
    public function show(Request $request, int $id): JsonResponse
    {
        $project = Project::with(['effectivenessBaseline', 'effectivenessEvaluations.evaluator:id,name,username'])->findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به ارزیابی اثربخشی این پروژه مجاز نیست.', [], 403);
        }

        $latest = $project->effectivenessEvaluations->first();
        $incomeGrowthPct = null;
        if ($latest && $latest->income_before > 0) {
            $incomeGrowthPct = round((($latest->income_after - $latest->income_before) / $latest->income_before) * 100, 2);
        }

        return ApiResponse::success([
            'project_id' => $project->id,
            'project_title' => $project->title,
            'baseline' => $project->effectivenessBaseline,
            'evaluations' => $project->effectivenessEvaluations,
            'computed_metrics' => [
                'latest_income_growth_pct' => $incomeGrowthPct,
                'latest_self_reliance_verdict' => $latest?->self_reliance_verdict,
                'latest_external_dependency_pct' => $latest?->external_dependency_pct,
                'latest_jobs_created' => $latest?->jobs_created,
            ],
        ]);
    }

    public function storeBaseline(Request $request, int $id): JsonResponse
    {
        $project = Project::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($project) || ! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm', 'evaluator', 'supervisor'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ثبت خط مبنای اثربخشی را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'baseline_income_rial' => ['required', 'integer', 'min:0'],
            'baseline_jobs' => ['required', 'integer', 'min:0'],
            'baseline_output_qty' => ['required', 'numeric', 'min:0'],
            'output_unit' => ['required', 'string', 'max:32'],
            'baseline_notes' => ['nullable', 'string'],
        ]);

        $baseline = EffectivenessBaseline::updateOrCreate(
            ['project_id' => $project->id],
            array_merge($validated, [
                'recorded_by' => $request->user()->id,
                'recorded_at' => now(),
                'is_demo' => false,
            ])
        );

        AuditLogger::log('effectiveness.baseline_saved', $request->user()->id, 'effectiveness_baseline', $baseline->id, [
            'project_id' => $project->id,
        ], $request, 201);

        return ApiResponse::success($baseline, [], 201);
    }

    public function storeEvaluation(Request $request, int $id): JsonResponse
    {
        $project = Project::findOrFail($id);
        $user = $request->user();
        $scope = AbacScope::forUser($user);

        if (! $scope->canAccessProject($project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این پروژه مجاز نیست.', [], 403);
        }

        if ($project->executor_id === $user->id) {
            return ApiResponse::error('SOD_VIOLATION', 'مجری پروژه نمی‌تواند ارزیابی اثربخشی پروژه خود را ثبت کند.', [], 403);
        }

        if (! $scope->hasRole(['evaluator', 'supervisor', 'holding_exec', 'holding_admin'])) {
            return ApiResponse::error('FORBIDDEN_ROLE', 'فقط ارزیاب یا ناظر مجاز به ثبت ارزیابی اثربخشی است.', [], 403);
        }

        $validated = $request->validate([
            'outputs_summary' => ['required', 'string'],
            'income_before' => ['required', 'integer', 'min:0'],
            'income_after' => ['required', 'integer', 'min:0'],
            'jobs_created' => ['required', 'integer', 'min:0'],
            'continuity_months' => ['sometimes', 'integer', 'min:0'],
            'continuity_score' => ['required', 'numeric', 'between:0,100'],
            'external_dependency_pct' => ['required', 'numeric', 'between:0,100'],
            'stakeholder_feedback_score' => ['required', 'numeric', 'between:0,100'],
            'self_reliance_verdict' => ['sometimes', 'in:self_reliant,transitioning,dependent'],
            'notes' => ['nullable', 'string'],
        ]);

        $verdict = $validated['self_reliance_verdict'] ?? match (true) {
            $validated['external_dependency_pct'] <= 25 && $validated['continuity_score'] >= 70 => 'self_reliant',
            $validated['external_dependency_pct'] <= 55 => 'transitioning',
            default => 'dependent',
        };

        $evaluation = EffectivenessEvaluation::create([
            'project_id' => $project->id,
            'outputs_summary' => $validated['outputs_summary'],
            'income_before' => $validated['income_before'],
            'income_after' => $validated['income_after'],
            'jobs_created' => $validated['jobs_created'],
            'continuity_months' => $validated['continuity_months'] ?? 0,
            'continuity_score' => $validated['continuity_score'],
            'external_dependency_pct' => $validated['external_dependency_pct'],
            'stakeholder_feedback_score' => $validated['stakeholder_feedback_score'],
            'self_reliance_verdict' => $verdict,
            'evaluated_by' => $user->id,
            'evaluated_at' => now(),
            'notes' => $validated['notes'] ?? null,
            'is_demo' => false,
        ]);

        AuditLogger::log('effectiveness.evaluated', $user->id, 'effectiveness_evaluation', $evaluation->id, [
            'project_id' => $project->id,
            'verdict' => $verdict,
        ], $request, 201);

        return ApiResponse::success($evaluation, [], 201);
    }

    public function summary(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $projectQuery = Project::query()->with(['company:id,name,sector', 'effectivenessEvaluations']);
        $scope->applyProjectScope($projectQuery);

        $projects = $projectQuery->get();
        $evaluated = [];
        $totalJobs = 0;
        $growthSum = 0.0;
        $growthCount = 0;
        $depSum = 0.0;
        $selfReliantCount = 0;

        foreach ($projects as $project) {
            $latest = $project->effectivenessEvaluations->sortByDesc('id')->first();
            if (! $latest) {
                continue;
            }
            $evaluated[] = $latest;
            $totalJobs += $latest->jobs_created;
            $depSum += (float) $latest->external_dependency_pct;
            if ($latest->self_reliance_verdict === 'self_reliant') {
                $selfReliantCount++;
            }
            if ($latest->income_before > 0) {
                $growthSum += (($latest->income_after - $latest->income_before) / $latest->income_before) * 100;
                $growthCount++;
            }
        }

        $evalCount = count($evaluated);

        return ApiResponse::success([
            'total_projects' => $projects->count(),
            'evaluated_projects' => $evalCount,
            'total_jobs_created' => $totalJobs,
            'avg_income_growth_pct' => $growthCount > 0 ? round($growthSum / $growthCount, 2) : 0.0,
            'avg_external_dependency_pct' => $evalCount > 0 ? round($depSum / $evalCount, 2) : 0.0,
            'self_reliant_count' => $selfReliantCount,
            'by_verdict' => collect($evaluated)->groupBy('self_reliance_verdict')->map->count(),
        ]);
    }
}
