<?php

namespace App\Modules\Reporting\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Effectiveness\Models\EffectivenessEvaluation;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectDiscrepancy;
use App\Modules\Support\Models\Ticket;
use App\Modules\Villages\Models\Village;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportingController extends Controller
{
    public function dashboard(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());

        $villageQuery = Village::query();
        $scope->applyVillageScope($villageQuery);

        $projectQuery = Project::query();
        $scope->applyProjectScope($projectQuery);
        $projects = $projectQuery->get();

        $ticketQuery = Ticket::query();
        $scope->applyTicketScope($ticketQuery);

        $data = [
            'roles' => $scope->roles,
            'villages_count' => $villageQuery->count(),
            'selected_villages_count' => (clone $villageQuery)->where('selection_status', 'selected')->count(),
            'projects_count' => $projects->count(),
            'projects_by_status' => $projects->groupBy('status')->map->count(),
            'projects_by_sector' => $projects->groupBy('sector')->map->count(),
            'avg_progress_pct' => $projects->count() > 0 ? round((float) $projects->avg('progress_pct'), 2) : 0.0,
            'open_discrepancies_count' => ProjectDiscrepancy::whereIn('project_id', $projects->pluck('id'))->whereIn('status', ['open', 'in_progress'])->count(),
            'open_tickets_count' => $ticketQuery->whereIn('status', ['open', 'assigned', 'in_progress'])->count(),
        ];

        if ($scope->canViewFinancials()) {
            $data['total_budget_rial'] = (int) $projects->sum('budget_rial');
            $data['total_spent_rial'] = (int) $projects->sum('spent_rial');
        }

        return ApiResponse::success($data);
    }

    public function export(Request $request): StreamedResponse|JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'in:projects,villages,effectiveness'],
            'format' => ['sometimes', 'in:csv,json'],
        ]);

        $type = $validated['type'];
        $format = $validated['format'] ?? 'json';
        $scope = AbacScope::forUser($request->user());

        $rows = match ($type) {
            'projects' => $this->exportProjects($scope),
            'villages' => $this->exportVillages($scope),
            'effectiveness' => $this->exportEffectiveness($scope),
        };

        AuditLogger::log('report.exported', $request->user()->id, 'export', $type, [
            'format' => $format,
            'rows_count' => count($rows),
        ], $request, 200);

        if ($format === 'json') {
            return ApiResponse::success($rows, [
                'type' => $type,
                'format' => 'json',
                'total' => count($rows),
            ]);
        }

        $filename = "hezar-roosta-{$type}-" . date('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($rows) {
            $handle = fopen('php://output', 'w');
            // UTF-8 BOM for clean Persian rendering in Excel
            fwrite($handle, "\xEF\xBB\xBF");
            if (! empty($rows)) {
                fputcsv($handle, array_keys($rows[0]));
                foreach ($rows as $row) {
                    fputcsv($handle, array_values($row));
                }
            }
            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    private function exportProjects(AbacScope $scope): array
    {
        $query = Project::query()->with(['company:id,name', 'village:id,name']);
        $scope->applyProjectScope($query);
        $canViewFin = $scope->canViewFinancials();

        return $query->orderBy('id')->get()->map(function (Project $p) use ($canViewFin) {
            $row = [
                'id' => $p->id,
                'code' => $p->code,
                'title' => $p->title,
                'company' => $p->company?->name,
                'village' => $p->village?->name,
                'sector' => $p->sector,
                'status' => $p->status,
                'progress_pct' => $p->progress_pct,
                'classification' => $p->classification,
            ];
            if ($canViewFin) {
                $row['budget_rial'] = $p->budget_rial;
                $row['spent_rial'] = $p->spent_rial;
            }

            return $row;
        })->all();
    }

    private function exportVillages(AbacScope $scope): array
    {
        $query = Village::query()->with('province:id,name');
        $scope->applyVillageScope($query);

        return $query->orderByDesc('composite_score')->get()->map(fn (Village $v) => [
            'id' => $v->id,
            'code' => $v->code,
            'name' => $v->name,
            'province' => $v->province?->name,
            'population' => $v->population,
            'primary_sector' => $v->primary_sector,
            'composite_score' => $v->composite_score,
            'selection_status' => $v->selection_status,
            'water_status' => $v->water_status,
        ])->all();
    }

    private function exportEffectiveness(AbacScope $scope): array
    {
        $projectIds = Project::query()->tap(fn ($q) => $scope->applyProjectScope($q))->pluck('id');

        return EffectivenessEvaluation::with('project:id,code,title')
            ->whereIn('project_id', $projectIds)
            ->orderByDesc('id')
            ->get()
            ->map(fn (EffectivenessEvaluation $e) => [
                'id' => $e->id,
                'project_code' => $e->project?->code,
                'project_title' => $e->project?->title,
                'income_before' => $e->income_before,
                'income_after' => $e->income_after,
                'jobs_created' => $e->jobs_created,
                'continuity_score' => $e->continuity_score,
                'external_dependency_pct' => $e->external_dependency_pct,
                'self_reliance_verdict' => $e->self_reliance_verdict,
            ])->all();
    }
}
