<?php

namespace App\Modules\Reporting\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Effectiveness\Models\EffectivenessEvaluation;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectDiscrepancy;
use App\Modules\Projects\Models\ProjectReport;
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
            'type' => ['required', 'in:projects,villages,effectiveness,discrepancies,field_reports,organizations,users,roles'],
            'format' => ['sometimes', 'in:csv,xlsx,json'],
            'province_id' => ['nullable', 'integer'],
            'company_id' => ['nullable', 'integer'],
            'sector' => ['nullable', 'string'],
            'status' => ['nullable', 'string'],
        ]);

        $type = $validated['type'];
        $format = $validated['format'] ?? 'json';
        $scope = AbacScope::forUser($request->user());

        $rows = match ($type) {
            'projects' => $this->exportProjects($scope, $validated),
            'villages' => $this->exportVillages($scope, $validated),
            'effectiveness' => $this->exportEffectiveness($scope, $validated),
            'discrepancies' => $this->exportDiscrepancies($scope, $validated),
            'field_reports' => $this->exportFieldReports($scope, $validated),
            'organizations' => $this->exportOrganizations(),
            'users' => $this->exportUsers($scope),
            'roles' => $this->exportRoles(),
        };

        AuditLogger::log('report.exported', $request->user()->id, 'export', $type, [
            'format' => $format,
            'rows_count' => count($rows),
            'province_id' => $validated['province_id'] ?? null,
        ], $request, 200);

        if ($format === 'json') {
            return ApiResponse::success($rows, [
                'type' => $type,
                'format' => 'json',
                'total' => count($rows),
            ]);
        }

        if ($format === 'xlsx') {
            $filename = "hezar-roosta-{$type}-" . date('Ymd-His') . '.xls';
            return response()->streamDownload(function () use ($rows, $type) {
                echo $this->buildExcelXml($rows, $type);
            }, $filename, [
                'Content-Type' => 'application/vnd.ms-excel; charset=UTF-8',
            ]);
        }

        $filename = "hezar-roosta-{$type}-" . date('Ymd-His') . '.csv';

        return response()->streamDownload(function () use ($rows) {
            $handle = fopen('php://output', 'w');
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

    private function buildExcelXml(array $rows, string $sheetName): string
    {
        $esc = fn ($v) => htmlspecialchars((string) $v, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        $xml = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
        $xml .= "<?mso-application progid=\"Excel.Sheet\"?>\n";
        $xml .= "<Workbook xmlns=\"urn:schemas-microsoft-com:office:spreadsheet\" xmlns:ss=\"urn:schemas-microsoft-com:office:spreadsheet\">\n";
        $xml .= "<Worksheet ss:Name=\"" . $esc(mb_substr($sheetName, 0, 28)) . "\" ss:RightToLeft=\"1\"><Table>\n";
        if (! empty($rows)) {
            $xml .= '<Row>';
            foreach (array_keys($rows[0]) as $col) {
                $xml .= '<Cell><Data ss:Type="String">' . $esc($col) . '</Data></Cell>';
            }
            $xml .= "</Row>\n";
            foreach ($rows as $row) {
                $xml .= '<Row>';
                foreach (array_values($row) as $val) {
                    $type = is_numeric($val) ? 'Number' : 'String';
                    $xml .= "<Cell><Data ss:Type=\"{$type}\">" . $esc($val ?? '') . '</Data></Cell>';
                }
                $xml .= "</Row>\n";
            }
        }
        $xml .= "</Table></Worksheet></Workbook>";
        return $xml;
    }

    private function exportProjects(AbacScope $scope, array $filters): array
    {
        $query = Project::query()->with(['company:id,name', 'village.province:id,name']);
        $scope->applyProjectScope($query);
        if (! empty($filters['province_id'])) {
            $pid = (int) $filters['province_id'];
            $query->whereHas('village', fn ($q) => $q->where('province_id', $pid));
        }
        if (! empty($filters['company_id'])) {
            $query->where('company_id', (int) $filters['company_id']);
        }
        if (! empty($filters['sector'])) {
            $query->where('sector', $filters['sector']);
        }
        if (! empty($filters['status'])) {
            $query->where('status', $filters['status']);
        }
        $canViewFin = $scope->canViewFinancials();

        return $query->orderBy('id')->get()->map(function (Project $p) use ($canViewFin) {
            $row = [
                'id' => $p->id,
                'code' => $p->code,
                'title' => $p->title,
                'company' => $p->company?->name,
                'province' => $p->village?->province?->name,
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

    private function exportVillages(AbacScope $scope, array $filters): array
    {
        $query = Village::query()->with(['province:id,name', 'county:id,name']);
        $scope->applyVillageScope($query);
        if (! empty($filters['province_id'])) {
            $query->where('province_id', (int) $filters['province_id']);
        }
        if (! empty($filters['sector'])) {
            $query->where('primary_sector', $filters['sector']);
        }

        return $query->orderByDesc('composite_score')->get()->map(fn (Village $v) => [
            'id' => $v->id,
            'code' => $v->code,
            'name' => $v->name,
            'province' => $v->province?->name,
            'county' => $v->county?->name,
            'population' => $v->population,
            'primary_sector' => $v->primary_sector,
            'composite_score' => $v->composite_score,
            'selection_status' => $v->selection_status,
            'water_status' => $v->water_status,
        ])->all();
    }

    private function exportEffectiveness(AbacScope $scope, array $filters): array
    {
        $projectQuery = Project::query()->tap(fn ($q) => $scope->applyProjectScope($q));
        if (! empty($filters['province_id'])) {
            $pid = (int) $filters['province_id'];
            $projectQuery->whereHas('village', fn ($q) => $q->where('province_id', $pid));
        }
        $projectIds = $projectQuery->pluck('id');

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
                'external_dependency_pct' => $e->external_dependency_pct,
                'self_reliance_verdict' => $e->self_reliance_verdict,
            ])->all();
    }

    private function exportDiscrepancies(AbacScope $scope, array $filters): array
    {
        $projectQuery = Project::query()->tap(fn ($q) => $scope->applyProjectScope($q));
        if (! empty($filters['province_id'])) {
            $pid = (int) $filters['province_id'];
            $projectQuery->whereHas('village', fn ($q) => $q->where('province_id', $pid));
        }
        $projectIds = $projectQuery->pluck('id');

        return ProjectDiscrepancy::with(['project:id,code,title', 'assignee:id,name'])
            ->whereIn('project_id', $projectIds)
            ->orderByDesc('id')
            ->get()
            ->map(fn (ProjectDiscrepancy $d) => [
                'id' => $d->id,
                'project_code' => $d->project?->code,
                'project_title' => $d->project?->title,
                'title' => $d->title,
                'severity' => $d->severity,
                'status' => $d->status,
                'assignee' => $d->assignee?->name,
                'due_date' => $d->due_date?->format('Y-m-d'),
            ])->all();
    }

    private function exportFieldReports(AbacScope $scope, array $filters): array
    {
        $projectQuery = Project::query()->tap(fn ($q) => $scope->applyProjectScope($q));
        if (! empty($filters['province_id'])) {
            $pid = (int) $filters['province_id'];
            $projectQuery->whereHas('village', fn ($q) => $q->where('province_id', $pid));
        }
        $projectIds = $projectQuery->pluck('id');

        return ProjectReport::with(['project:id,code,title', 'reporter:id,name'])
            ->whereIn('project_id', $projectIds)
            ->orderByDesc('id')
            ->get()
            ->map(fn (ProjectReport $r) => [
                'id' => $r->id,
                'project_code' => $r->project?->code,
                'project_title' => $r->project?->title,
                'report_type' => $r->report_type,
                'physical_progress_pct' => $r->physical_progress_pct,
                'inspection_status' => $r->inspection_status,
                'reporter' => $r->reporter?->name,
                'submitted_at' => $r->submitted_at?->toIso8601String(),
            ])->all();
    }

    private function exportOrganizations(): array
    {
        return \App\Modules\IAM\Models\Organization::with('parent:id,name')->orderBy('id')->get()->map(fn ($o) => [
            'id' => $o->id,
            'name' => $o->name,
            'type' => $o->type,
            'sector' => $o->sector,
            'parent' => $o->parent?->name,
            'national_id' => $o->national_id,
            'is_active' => $o->is_active ? 'فعال' : 'غیرفعال',
        ])->all();
    }

    private function exportUsers(AbacScope $scope): array
    {
        $q = \App\Models\User::with(['roleAssignments' => fn ($r) => $r->where('is_active', true)->with(['role', 'company', 'province', 'village'])]);
        if (! $scope->isHoldingWide() && ! empty($scope->companyIds)) {
            $cids = $scope->companyIds;
            $q->whereHas('roleAssignments', fn ($rq) => $rq->whereIn('company_id', $cids));
        }
        return $q->orderBy('id')->get()->map(fn ($u) => [
            'id' => $u->id,
            'name' => $u->name,
            'username' => $u->username,
            'email' => $u->email,
            'is_active' => $u->is_active ? 'فعال' : 'غیرفعال',
            'mfa_enabled' => $u->mfa_enabled ? 'فعال' : 'غیرفعال',
            'roles_and_scopes' => $u->roleAssignments->map(fn ($ra) => ($ra->role?->display_name ?? '') . ($ra->company ? " ({$ra->company->name})" : '') . ($ra->village ? " [روستا: {$ra->village->name}]" : ''))->implode(' | '),
        ])->all();
    }

    private function exportRoles(): array
    {
        return \App\Modules\IAM\Models\Role::with('permissions')->orderBy('id')->get()->map(fn ($r) => [
            'id' => $r->id,
            'name' => $r->name,
            'display_name' => $r->display_name,
            'permissions_count' => $r->permissions->count(),
            'permissions' => $r->permissions->pluck('name')->implode(', '),
        ])->all();
    }
}
