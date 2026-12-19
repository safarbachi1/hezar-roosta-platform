<?php

namespace App\Modules\Villages\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\IAM\Models\Province;
use App\Modules\Projects\Models\Project;
use App\Modules\Villages\Models\Village;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class KamarbastehController extends Controller
{
    public function hierarchy(Request $request): JsonResponse
    {
        $user = $request->user();
        $scope = AbacScope::forUser($user);
        $isOnlyKamarbasteh = ! $scope->isHoldingWide()
            && $scope->hasRole(['village_lead', 'kamarbasteh'])
            && ! $scope->hasRole(['provincial_rep', 'company_ceo', 'company_pm']);

        $villagesQuery = Village::query()
            ->with([
                'province:id,name,center_lat,center_lng',
                'county:id,name',
                'assignedKamarbasteh:id,name,email,phone',
                'projects:id,village_id,status,progress_pct',
            ]);

        if ($isOnlyKamarbasteh) {
            $villagesQuery->where(function ($q) use ($user, $scope) {
                $q->where('assigned_kamarbasteh_id', $user->id);
                if (! empty($scope->villageIds)) {
                    $q->orWhereIn('id', $scope->villageIds);
                }
            });
        } elseif (! $scope->isHoldingWide() && ! empty($scope->provinceIds)) {
            $villagesQuery->whereIn('province_id', $scope->provinceIds);
        }

        $villages = $villagesQuery->get();

        // Also gather all active kamarbasteh users for counts
        $allKamarbastehUsers = User::query()
            ->where('is_active', true)
            ->whereHas('roleAssignments.role', fn ($q) => $q->whereIn('name', ['village_lead', 'kamarbasteh']))
            ->get(['id', 'name', 'email', 'phone'])
            ->keyBy('id');

        $provincesMap = [];
        $allCountiesSet = [];
        $allKamarIdsSet = [];
        $totalProjects = 0;
        $progressSum = 0.0;
        $progressCount = 0;

        foreach ($villages as $v) {
            $prov = $v->province;
            if (! $prov) {
                continue;
            }
            $pid = $prov->id;
            $provincesMap[$pid] ??= [
                'province_id' => $pid,
                'province_name' => $prov->name,
                'center_lat' => (float) $prov->center_lat,
                'center_lng' => (float) $prov->center_lng,
                'kamarbasteh_ids' => [],
                'counties' => [],
                'villages_count' => 0,
                'projects_count' => 0,
                '_progress_sum' => 0.0,
                '_progress_count' => 0,
                'kamarbastehs' => [],
            ];

            $provincesMap[$pid]['villages_count']++;
            $countyName = $v->county?->name ?? 'بخش مرکزی';
            $provincesMap[$pid]['counties'][$countyName] = true;
            $allCountiesSet["{$pid}:{$countyName}"] = true;

            $vProjects = $v->projects ?? collect();
            $vpCount = $vProjects->count();
            $vpAvg = $vpCount > 0 ? round((float) $vProjects->avg('progress_pct'), 1) : 0.0;

            $provincesMap[$pid]['projects_count'] += $vpCount;
            $totalProjects += $vpCount;
            if ($vpCount > 0) {
                $provincesMap[$pid]['_progress_sum'] += (float) $vProjects->sum('progress_pct');
                $provincesMap[$pid]['_progress_count'] += $vpCount;
                $progressSum += (float) $vProjects->sum('progress_pct');
                $progressCount += $vpCount;
            }

            $kId = $v->assigned_kamarbasteh_id ?: 0;
            $kUser = $kId ? ($v->assignedKamarbasteh ?? $allKamarbastehUsers->get($kId)) : null;
            $kKey = $kId > 0 ? "u_{$kId}" : 'unassigned';

            if ($kId > 0) {
                $provincesMap[$pid]['kamarbasteh_ids'][$kId] = true;
                $allKamarIdsSet[$kId] = true;
            }

            $provincesMap[$pid]['kamarbastehs'][$kKey] ??= [
                'id' => $kId,
                'name' => $kUser?->name ?? 'تعیین‌نشده (نیازمند ارجاع)',
                'email' => $kUser?->email ?? '',
                'phone' => $kUser?->phone ?? '',
                'is_assigned' => $kId > 0,
                'counties' => [],
                'villages' => [],
                'projects_count' => 0,
                '_progress_sum' => 0.0,
                '_progress_count' => 0,
            ];

            $provincesMap[$pid]['kamarbastehs'][$kKey]['counties'][$countyName] = true;
            $provincesMap[$pid]['kamarbastehs'][$kKey]['projects_count'] += $vpCount;
            if ($vpCount > 0) {
                $provincesMap[$pid]['kamarbastehs'][$kKey]['_progress_sum'] += (float) $vProjects->sum('progress_pct');
                $provincesMap[$pid]['kamarbastehs'][$kKey]['_progress_count'] += $vpCount;
            }

            $provincesMap[$pid]['kamarbastehs'][$kKey]['villages'][] = [
                'id' => $v->id,
                'name' => $v->name,
                'code' => $v->code,
                'county_name' => $countyName,
                'workflow_stage' => $v->workflow_stage,
                'composite_score' => (float) $v->composite_score,
                'projects_count' => $vpCount,
                'avg_progress_pct' => $vpAvg,
            ];
        }

        // Normalize arrays and compute averages & heatmap intensities
        $maxProjects = 1;
        $provincesList = [];
        foreach ($provincesMap as $pData) {
            $maxProjects = max($maxProjects, $pData['projects_count']);
            $pAvg = $pData['_progress_count'] > 0
                ? round($pData['_progress_sum'] / $pData['_progress_count'], 1)
                : 0.0;

            $kList = [];
            foreach ($pData['kamarbastehs'] as $kData) {
                $kAvg = $kData['_progress_count'] > 0
                    ? round($kData['_progress_sum'] / $kData['_progress_count'], 1)
                    : 0.0;

                $regionsMap = [];
                foreach ($kData['villages'] as $vv) {
                    $cName = $vv['county_name'] ?: 'بخش مرکزی';
                    $regionsMap[$cName] ??= [
                        'county_name' => $cName,
                        'villages_count' => 0,
                        'projects_count' => 0,
                        '_progress_sum' => 0.0,
                        '_progress_count' => 0,
                        'villages' => [],
                    ];
                    $regionsMap[$cName]['villages_count']++;
                    $regionsMap[$cName]['projects_count'] += $vv['projects_count'];
                    if ($vv['projects_count'] > 0) {
                        $regionsMap[$cName]['_progress_sum'] += $vv['avg_progress_pct'] * $vv['projects_count'];
                        $regionsMap[$cName]['_progress_count'] += $vv['projects_count'];
                    }
                    $regionsMap[$cName]['villages'][] = $vv;
                }

                $regionsList = [];
                foreach ($regionsMap as $rData) {
                    $regionsList[] = [
                        'county_name' => $rData['county_name'],
                        'villages_count' => $rData['villages_count'],
                        'projects_count' => $rData['projects_count'],
                        'avg_progress_pct' => $rData['_progress_count'] > 0
                            ? round($rData['_progress_sum'] / $rData['_progress_count'], 1)
                            : 0.0,
                        'villages' => $rData['villages'],
                    ];
                }

                $kList[] = [
                    'id' => $kData['id'],
                    'name' => $kData['name'],
                    'email' => $kData['email'],
                    'phone' => $kData['phone'],
                    'is_assigned' => $kData['is_assigned'],
                    'counties' => array_keys($kData['counties']),
                    'regions_count' => count($regionsList),
                    'regions' => $regionsList,
                    'villages_count' => count($kData['villages']),
                    'projects_count' => $kData['projects_count'],
                    'avg_progress_pct' => $kAvg,
                    'villages' => $kData['villages'],
                ];
            }

            $provincesList[] = [
                'province_id' => $pData['province_id'],
                'province_name' => $pData['province_name'],
                'center_lat' => $pData['center_lat'],
                'center_lng' => $pData['center_lng'],
                'kamarbasteh_count' => count($pData['kamarbasteh_ids']),
                'counties' => array_keys($pData['counties']),
                'counties_count' => count($pData['counties']),
                'villages_count' => $pData['villages_count'],
                'projects_count' => $pData['projects_count'],
                'avg_progress_pct' => $pAvg,
                'kamarbastehs' => $kList,
            ];
        }

        usort($provincesList, fn ($a, $b) => $b['projects_count'] <=> $a['projects_count'] ?: $b['villages_count'] <=> $a['villages_count']);

        $heatmapProjects = [];
        $heatmapProgress = [];
        foreach ($provincesList as $pl) {
            if (! $pl['center_lat'] || ! $pl['center_lng']) {
                continue;
            }
            if ($pl['projects_count'] > 0 || $pl['villages_count'] > 0) {
                $heatmapProjects[] = [
                    'province_id' => $pl['province_id'],
                    'province_name' => $pl['province_name'],
                    'lat' => $pl['center_lat'],
                    'lng' => $pl['center_lng'],
                    'count' => $pl['projects_count'],
                    'active_count' => $pl['villages_count'],
                    'intensity' => round(max(0.15, $pl['projects_count'] / $maxProjects), 2),
                ];
                $heatmapProgress[] = [
                    'province_id' => $pl['province_id'],
                    'province_name' => $pl['province_name'],
                    'lat' => $pl['center_lat'],
                    'lng' => $pl['center_lng'],
                    'count' => (int) round($pl['avg_progress_pct']),
                    'active_count' => $pl['projects_count'],
                    'intensity' => round(max(0.1, min(1, $pl['avg_progress_pct'] / 100)), 2),
                ];
            }
        }

        return ApiResponse::success([
            'is_self_view' => $isOnlyKamarbasteh,
            'summary' => [
                'total_kamarbastehs' => count($allKamarIdsSet) ?: $allKamarbastehUsers->count(),
                'provinces_covered' => count($provincesList),
                'regions_covered' => count($allCountiesSet),
                'villages_covered' => $villages->count(),
                'projects_count' => $totalProjects,
                'avg_progress_pct' => $progressCount > 0 ? round($progressSum / $progressCount, 1) : 0.0,
            ],
            'provinces' => $provincesList,
            'heatmap_projects' => $heatmapProjects,
            'heatmap_progress' => $heatmapProgress,
        ]);
    }
}
