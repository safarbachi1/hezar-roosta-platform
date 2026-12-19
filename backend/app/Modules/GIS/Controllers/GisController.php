<?php

namespace App\Modules\GIS\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\IAM\Models\Province;
use App\Modules\Projects\Models\Project;
use App\Modules\Villages\Models\Village;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\SpatialHelper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class GisController extends Controller
{
    public function layers(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $canViewFinancials = $scope->canViewFinancials();

        $villageQuery = Village::query()->with('province:id,name,code');
        $scope->applyVillageScope($villageQuery);

        if ($provinceId = $request->input('province_id')) {
            $villageQuery->where('province_id', (int) $provinceId);
        }
        if ($sector = $request->input('sector')) {
            $villageQuery->where('primary_sector', $sector);
        }
        if ($request->filled(['lat', 'lng', 'radius_km'])) {
            SpatialHelper::withinRadius(
                $villageQuery,
                (float) $request->input('lat'),
                (float) $request->input('lng'),
                (float) $request->input('radius_km')
            );
        }

        $villages = $villageQuery->get();

        // Precise Haversine filter on non-PostGIS drivers when radius_km is requested
        if ($request->filled(['lat', 'lng', 'radius_km']) && ! SpatialHelper::isPostGis()) {
            $lat = (float) $request->input('lat');
            $lng = (float) $request->input('lng');
            $radius = (float) $request->input('radius_km');
            $villages = $villages->filter(
                fn (Village $v) => SpatialHelper::haversineKm($lat, $lng, (float) $v->lat, (float) $v->lng) <= $radius
            )->values();
        }

        $projectQuery = Project::query()->with([
            'village.province',
            'village.county:id,name',
            'company:id,name,sector',
            'manager:id,name',
            'executor:id,name',
            'supervisor:id,name',
        ]);
        $scope->applyProjectScope($projectQuery);
        if ($provinceId = $request->input('province_id')) {
            $projectQuery->whereHas('village', fn ($q) => $q->where('province_id', (int) $provinceId));
        }
        if ($sector = $request->input('sector')) {
            $projectQuery->where('sector', $sector);
        }
        if ($status = $request->input('status')) {
            $projectQuery->where('status', $status);
        }
        $projects = $projectQuery->get();

        // Map village_id -> assigned village_lead (کمربسته) names
        $villageLeadsMap = \App\Modules\IAM\Models\UserRoleAssignment::query()
            ->with(['user:id,name', 'role:id,name'])
            ->where('is_active', true)
            ->whereNotNull('village_id')
            ->whereHas('role', fn ($q) => $q->where('name', 'village_lead'))
            ->get()
            ->groupBy('village_id')
            ->map(fn ($items) => $items->pluck('user.name')->filter()->values()->all());

        $features = [];
        foreach ($villages as $village) {
            $features[] = SpatialHelper::toPointFeature((float) $village->lat, (float) $village->lng, [
                'layer' => 'village',
                'entity_id' => $village->id,
                'code' => $village->code,
                'name' => $village->name,
                'province_id' => $village->province_id,
                'province_name' => $village->province?->name,
                'primary_sector' => $village->primary_sector,
                'composite_score' => $village->composite_score,
                'selection_status' => $village->selection_status,
                'population' => $village->population,
                'water_status' => $village->water_status,
                'is_demo' => $village->is_demo,
            ], 'village-' . $village->id);
        }

        foreach ($projects as $project) {
            if (! $project->village) {
                continue;
            }
            $props = [
                'layer' => 'project',
                'entity_id' => $project->id,
                'code' => $project->code,
                'title' => $project->title,
                'sector' => $project->sector,
                'status' => $project->status,
                'progress_pct' => $project->progress_pct,
                'company_id' => $project->company_id,
                'company_name' => $project->company?->name,
                'village_id' => $project->village_id,
                'village_name' => $project->village->name,
                'county_name' => $project->village->county?->name,
                'province_id' => $project->village->province_id,
                'province_name' => $project->village->province?->name,
                'manager_name' => $project->manager?->name,
                'executor_name' => $project->executor?->name,
                'supervisor_name' => $project->supervisor?->name,
                'village_leads' => $villageLeadsMap->get($project->village_id, []),
                'classification' => $project->classification,
                'is_demo' => $project->is_demo,
            ];
            if ($canViewFinancials) {
                $props['budget_rial'] = $project->budget_rial;
                $props['spent_rial'] = $project->spent_rial;
            }

            $features[] = SpatialHelper::toPointFeature(
                (float) $project->village->lat,
                (float) $project->village->lng,
                $props,
                'project-' . $project->id
            );
        }

        $zoneStats = [];
        foreach ($villages as $v) {
            $pid = $v->province_id;
            $zoneStats[$pid] ??= ['villages_count' => 0, 'projects_count' => 0, '_progress_sum' => 0];
            $zoneStats[$pid]['villages_count']++;
        }
        foreach ($projects as $p) {
            $pid = $p->village?->province_id;
            if (! $pid) {
                continue;
            }
            $zoneStats[$pid] ??= ['villages_count' => 0, 'projects_count' => 0, '_progress_sum' => 0];
            $zoneStats[$pid]['projects_count']++;
            $zoneStats[$pid]['_progress_sum'] += (float) $p->progress_pct;
        }
        foreach ($zoneStats as &$st) {
            $st['avg_progress_pct'] = $st['projects_count'] > 0 ? round($st['_progress_sum'] / $st['projects_count'], 1) : 0;
            unset($st['_progress_sum']);
        }
        $provinces = Province::query()
            ->when($provinceId, fn ($q) => $q->where('id', (int) $provinceId))
            ->get();
        $zoneFeatures = SpatialHelper::buildProvinceZoneFeatures($provinces, $zoneStats);

        return ApiResponse::success(SpatialHelper::toFeatureCollection($features, ['zones' => $zoneFeatures]), [
            'villages_count' => $villages->count(),
            'projects_count' => $projects->count(),
            'zones_count' => count($zoneFeatures),
            'financials_included' => $canViewFinancials,
        ]);
    }

    public function density(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());

        $villageQuery = Village::query()->with('province:id,name,center_lat,center_lng');
        $scope->applyVillageScope($villageQuery);
        $villages = $villageQuery->get();

        $projectQuery = Project::query()->with('village:id,province_id');
        $scope->applyProjectScope($projectQuery);
        $projects = $projectQuery->get();

        $byProvince = [];
        foreach ($villages as $v) {
            $pid = $v->province_id;
            if (! isset($byProvince[$pid])) {
                $byProvince[$pid] = [
                    'province_id' => $pid,
                    'province_name' => $v->province?->name,
                    'center_lat' => $v->province?->center_lat,
                    'center_lng' => $v->province?->center_lng,
                    'villages_count' => 0,
                    'avg_composite_score' => 0.0,
                    'projects_count' => 0,
                    'sectors' => ['agriculture' => 0, 'livestock' => 0, 'fisheries' => 0, 'tourism' => 0],
                    '_score_sum' => 0.0,
                ];
            }
            $byProvince[$pid]['villages_count']++;
            $byProvince[$pid]['_score_sum'] += (float) $v->composite_score;
        }

        foreach ($projects as $p) {
            $pid = $p->village?->province_id;
            if (! $pid || ! isset($byProvince[$pid])) {
                continue;
            }
            $byProvince[$pid]['projects_count']++;
            if (isset($byProvince[$pid]['sectors'][$p->sector])) {
                $byProvince[$pid]['sectors'][$p->sector]++;
            }
        }

        $result = array_values(array_map(function ($row) {
            $row['avg_composite_score'] = $row['villages_count'] > 0
                ? round($row['_score_sum'] / $row['villages_count'], 2)
                : 0.0;
            unset($row['_score_sum']);

            return $row;
        }, $byProvince));

        return ApiResponse::success($result);
    }

    public function compare(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'province_a' => ['required', 'integer', 'exists:provinces,id'],
            'province_b' => ['required', 'integer', 'exists:provinces,id'],
        ]);

        $scope = AbacScope::forUser($request->user());
        if (! $scope->isHoldingWide() && ! empty($scope->provinceIds)) {
            if (! in_array((int) $validated['province_a'], $scope->provinceIds, true)
                || ! in_array((int) $validated['province_b'], $scope->provinceIds, true)) {
                return ApiResponse::error('FORBIDDEN_SCOPE', 'مقایسه استان خارج از محدوده دسترسی شما مجاز نیست.', [], 403);
            }
        }

        return ApiResponse::success([
            'province_a' => $this->provinceMetrics((int) $validated['province_a'], $scope),
            'province_b' => $this->provinceMetrics((int) $validated['province_b'], $scope),
        ]);
    }

    public function heatmaps(Request $request): JsonResponse
    {
        $provinces = Province::query()->get(['id', 'name', 'center_lat', 'center_lng']);
        $projects = Project::query()->with('village:id,province_id')->get(['id', 'village_id', 'status']);
        $feedbacks = \App\Modules\PublicPortal\Models\PublicFeedback::query()
            ->with('village:id,province_id')
            ->get(['id', 'village_id', 'status']);
        $tickets = \App\Modules\Support\Models\Ticket::query()
            ->with('project.village:id,province_id')
            ->get(['id', 'province_id', 'project_id', 'status']);

        $projectCounts = [];
        $activeProjectCounts = [];
        foreach ($projects as $p) {
            $pid = $p->village?->province_id;
            if (! $pid) continue;
            $projectCounts[$pid] = ($projectCounts[$pid] ?? 0) + 1;
            if (in_array($p->status, ['in_progress', 'approved', 'under_review'], true)) {
                $activeProjectCounts[$pid] = ($activeProjectCounts[$pid] ?? 0) + 1;
            }
        }

        $ticketCounts = [];
        foreach ($feedbacks as $f) {
            $pid = $f->village?->province_id;
            if (! $pid) continue;
            $ticketCounts[$pid] = ($ticketCounts[$pid] ?? 0) + 1;
        }
        foreach ($tickets as $t) {
            $pid = $t->province_id ?? $t->project?->village?->province_id;
            if (! $pid) continue;
            $ticketCounts[$pid] = ($ticketCounts[$pid] ?? 0) + 1;
        }

        $maxProj = max(1, ! empty($projectCounts) ? max($projectCounts) : 1);
        $maxTick = max(1, ! empty($ticketCounts) ? max($ticketCounts) : 1);

        $projectPoints = [];
        $ticketPoints = [];
        foreach ($provinces as $prov) {
            if (! $prov->center_lat || ! $prov->center_lng) continue;
            $pCnt = $projectCounts[$prov->id] ?? 0;
            $aCnt = $activeProjectCounts[$prov->id] ?? 0;
            $tCnt = $ticketCounts[$prov->id] ?? 0;
            if ($pCnt > 0) {
                $projectPoints[] = [
                    'province_id' => $prov->id,
                    'province_name' => $prov->name,
                    'lat' => (float) $prov->center_lat,
                    'lng' => (float) $prov->center_lng,
                    'count' => $pCnt,
                    'active_count' => $aCnt,
                    'intensity' => round($pCnt / $maxProj, 2),
                ];
            }
            if ($tCnt > 0) {
                $ticketPoints[] = [
                    'province_id' => $prov->id,
                    'province_name' => $prov->name,
                    'lat' => (float) $prov->center_lat,
                    'lng' => (float) $prov->center_lng,
                    'count' => $tCnt,
                    'intensity' => round($tCnt / $maxTick, 2),
                ];
            }
        }

        return ApiResponse::success([
            'project_heatmap' => $projectPoints,
            'ticket_heatmap' => $ticketPoints,
        ]);
    }

    private function provinceMetrics(int $provinceId, AbacScope $scope): array
    {
        $province = Province::findOrFail($provinceId);
        $villages = Village::where('province_id', $provinceId)->get();

        $projectQuery = Project::query()->whereHas('village', fn ($q) => $q->where('province_id', $provinceId));
        $scope->applyProjectScope($projectQuery);
        $projects = $projectQuery->get();

        return [
            'province_id' => $province->id,
            'province_name' => $province->name,
            'villages_count' => $villages->count(),
            'selected_villages' => $villages->where('selection_status', 'selected')->count(),
            'avg_composite_score' => $villages->count() > 0 ? round((float) $villages->avg('composite_score'), 2) : 0.0,
            'total_population' => (int) $villages->sum('population'),
            'projects_count' => $projects->count(),
            'avg_project_progress' => $projects->count() > 0 ? round((float) $projects->avg('progress_pct'), 2) : 0.0,
            'projects_by_sector' => $projects->groupBy('sector')->map->count(),
        ];
    }
}
