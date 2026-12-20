<?php

namespace App\Modules\Reporting\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\Effectiveness\Models\EffectivenessEvaluation;
use App\Modules\IAM\Models\Organization;
use App\Modules\Projects\Models\Project;
use App\Modules\Villages\Models\Village;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TopPerformersController extends Controller
{
    public function publicIndex(): JsonResponse
    {
        $payload = $this->buildLeaderboards(null, true);

        return ApiResponse::success($payload);
    }

    public function index(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $payload = $this->buildLeaderboards($scope, false);

        return ApiResponse::success($payload);
    }

    private function buildLeaderboards(?AbacScope $scope, bool $isPublic): array
    {
        $villagesQuery = Village::query()->with([
            'province:id,name',
            'county:id,name',
            'assignedKamarbasteh:id,name',
        ]);
        $projectsQuery = Project::query()->with([
            'company:id,name,sector',
            'village:id,name,province_id,county_id,composite_score,assigned_kamarbasteh_id',
            'village.province:id,name',
            'village.county:id,name',
        ]);

        if ($isPublic) {
            $projectsQuery->where('classification', '!=', 'confidential');
            $villagesQuery->where('classification', '!=', 'confidential');
        } elseif ($scope && ! $scope->isHoldingWide()) {
            $scope->applyVillageScope($villagesQuery);
            $scope->applyProjectScope($projectsQuery);
        }

        $villages = $villagesQuery->get();
        $projects = $projectsQuery->get();
        $projectIds = $projects->pluck('id')->all();

        // Preload latest effectiveness evaluation per project
        $evaluations = empty($projectIds)
            ? collect()
            : EffectivenessEvaluation::query()
                ->whereIn('project_id', $projectIds)
                ->orderBy('evaluated_at')
                ->get()
                ->groupBy('project_id')
                ->map(fn ($group) => $group->last());

        $evalScoreForProject = function (int $projectId, ?Village $village) use ($evaluations): array {
            $ev = $evaluations->get($projectId);
            if ($ev) {
                $income = min(100, max(0, (float) ($ev->income_growth_pct ?? 0)));
                $independence = min(100, max(0, 100 - (float) ($ev->external_dependency_pct ?? 40)));
                $jobsScore = min(100, max(0, (float) ($ev->jobs_created ?? 0) * 3.0));
                $score = round(($income * 0.4) + ($independence * 0.35) + ($jobsScore * 0.25), 1);

                return [
                    'score' => $score,
                    'source' => 'evaluation',
                    'jobs' => (int) ($ev->jobs_created ?? 0),
                    'income_growth' => (float) ($ev->income_growth_pct ?? 0),
                ];
            }

            $comp = (float) ($village?->composite_score ?? 0);

            return [
                'score' => round($comp, 1),
                'source' => 'composite_score',
                'jobs' => 0,
                'income_growth' => 0.0,
            ];
        };

        // 1. Companies
        $companyOrgs = Organization::query()
            ->where('type', 'subsidiary')
            ->get(['id', 'name', 'sector']);

        $companiesMap = [];
        foreach ($companyOrgs as $org) {
            $companiesMap[$org->id] = [
                'id' => $org->id,
                'name' => $org->name,
                'subtitle' => $this->sectorLabel($org->sector),
                'sector' => $org->sector,
                'projects_count' => 0,
                'villages_set' => [],
                '_progress_sum' => 0.0,
                '_eff_sum' => 0.0,
                '_eff_count' => 0,
                'has_eval' => false,
                'jobs_created' => 0,
                '_income_sum' => 0.0,
                '_income_count' => 0,
            ];
        }

        foreach ($projects as $p) {
            $cid = $p->company_id;
            if (! $cid) {
                continue;
            }
            if (! isset($companiesMap[$cid])) {
                $companiesMap[$cid] = [
                    'id' => $cid,
                    'name' => $p->company?->name ?? 'شرکت تخصصی',
                    'subtitle' => $this->sectorLabel($p->sector),
                    'sector' => $p->sector,
                    'projects_count' => 0,
                    'villages_set' => [],
                    '_progress_sum' => 0.0,
                    '_eff_sum' => 0.0,
                    '_eff_count' => 0,
                    'has_eval' => false,
                    'jobs_created' => 0,
                    '_income_sum' => 0.0,
                    '_income_count' => 0,
                ];
            }

            $ev = $evalScoreForProject($p->id, $p->village);
            $companiesMap[$cid]['projects_count']++;
            if ($p->village_id) {
                $companiesMap[$cid]['villages_set'][$p->village_id] = true;
            }
            $companiesMap[$cid]['_progress_sum'] += (float) $p->progress_pct;
            $companiesMap[$cid]['_eff_sum'] += $ev['score'];
            $companiesMap[$cid]['_eff_count']++;
            $companiesMap[$cid]['jobs_created'] += $ev['jobs'];
            if ($ev['source'] === 'evaluation') {
                $companiesMap[$cid]['has_eval'] = true;
                $companiesMap[$cid]['_income_sum'] += $ev['income_growth'];
                $companiesMap[$cid]['_income_count']++;
            }
        }

        $companies = [];
        foreach ($companiesMap as $row) {
            $companies[] = [
                'id' => $row['id'],
                'name' => $row['name'],
                'subtitle' => $row['subtitle'],
                'sector' => $row['sector'],
                'projects_count' => $row['projects_count'],
                'villages_count' => count($row['villages_set']),
                'avg_progress_pct' => $row['projects_count'] > 0
                    ? round($row['_progress_sum'] / $row['projects_count'], 1)
                    : 0.0,
                'effectiveness_score' => $row['_eff_count'] > 0
                    ? round($row['_eff_sum'] / $row['_eff_count'], 1)
                    : 0.0,
                'effectiveness_source' => $row['has_eval'] ? 'evaluation' : 'composite_score',
                'jobs_created' => $row['jobs_created'],
                'avg_income_growth_pct' => $row['_income_count'] > 0
                    ? round($row['_income_sum'] / $row['_income_count'], 1)
                    : 0.0,
            ];
        }

        // 2. Kamarbastehs — راهبران (کمربسته‌ها)
        $kamarMap = [];
        $projectsByVillage = $projects->groupBy('village_id');

        foreach ($villages as $v) {
            $kid = $v->assigned_kamarbasteh_id;
            if (! $kid || ! $v->assignedKamarbasteh) {
                continue;
            }
            if (! isset($kamarMap[$kid])) {
                $kamarMap[$kid] = [
                    'id' => $kid,
                    'name' => $this->sanitizeKamarName($v->assignedKamarbasteh->name, $isPublic),
                    'provinces_set' => [],
                    'regions_set' => [],
                    'villages_count' => 0,
                    'projects_count' => 0,
                    '_progress_sum' => 0.0,
                    '_eff_sum' => 0.0,
                    '_eff_count' => 0,
                    'has_eval' => false,
                    'jobs_created' => 0,
                ];
            }

            $kamarMap[$kid]['villages_count']++;
            if ($v->province?->name) {
                $kamarMap[$kid]['provinces_set'][$v->province->name] = true;
            }
            if ($v->county?->name) {
                $kamarMap[$kid]['regions_set'][$v->county->name] = true;
            }

            $vProjects = $projectsByVillage->get($v->id, collect());
            if ($vProjects->isEmpty()) {
                $kamarMap[$kid]['_eff_sum'] += (float) $v->composite_score;
                $kamarMap[$kid]['_eff_count']++;
            } else {
                foreach ($vProjects as $p) {
                    $ev = $evalScoreForProject($p->id, $v);
                    $kamarMap[$kid]['projects_count']++;
                    $kamarMap[$kid]['_progress_sum'] += (float) $p->progress_pct;
                    $kamarMap[$kid]['_eff_sum'] += $ev['score'];
                    $kamarMap[$kid]['_eff_count']++;
                    $kamarMap[$kid]['jobs_created'] += $ev['jobs'];
                    if ($ev['source'] === 'evaluation') {
                        $kamarMap[$kid]['has_eval'] = true;
                    }
                }
            }
        }

        $kamarbastehs = [];
        foreach ($kamarMap as $row) {
            $provList = array_keys($row['provinces_set']);
            $regList = array_keys($row['regions_set']);
            $subtitle = implode('، ', $provList);
            if (! empty($regList)) {
                $subtitle .= ($subtitle ? ' • ' : '') . implode('، ', $regList);
            }
            $kamarbastehs[] = [
                'id' => $row['id'],
                'name' => $row['name'],
                'subtitle' => $subtitle ?: 'راهبر (کمربسته)',
                'regions_count' => count($regList),
                'villages_count' => $row['villages_count'],
                'projects_count' => $row['projects_count'],
                'avg_progress_pct' => $row['projects_count'] > 0
                    ? round($row['_progress_sum'] / $row['projects_count'], 1)
                    : 0.0,
                'effectiveness_score' => $row['_eff_count'] > 0
                    ? round($row['_eff_sum'] / $row['_eff_count'], 1)
                    : 0.0,
                'effectiveness_source' => $row['has_eval'] ? 'evaluation' : 'composite_score',
                'jobs_created' => $row['jobs_created'],
            ];
        }

        // 3. Provinces
        $provMap = [];
        foreach ($villages as $v) {
            $pid = $v->province_id;
            if (! $pid || ! $v->province) {
                continue;
            }
            $provMap[$pid] ??= [
                'id' => $pid,
                'name' => 'استان ' . $v->province->name,
                'raw_name' => $v->province->name,
                'villages_count' => 0,
                'projects_count' => 0,
                'kamar_set' => [],
                'regions_set' => [],
                '_progress_sum' => 0.0,
                '_eff_sum' => 0.0,
                '_eff_count' => 0,
                'has_eval' => false,
                'jobs_created' => 0,
            ];

            $provMap[$pid]['villages_count']++;
            if ($v->assigned_kamarbasteh_id) {
                $provMap[$pid]['kamar_set'][$v->assigned_kamarbasteh_id] = true;
            }
            if ($v->county?->name) {
                $provMap[$pid]['regions_set'][$v->county->name] = true;
            }

            $vProjects = $projectsByVillage->get($v->id, collect());
            if ($vProjects->isEmpty()) {
                $provMap[$pid]['_eff_sum'] += (float) $v->composite_score;
                $provMap[$pid]['_eff_count']++;
            } else {
                foreach ($vProjects as $p) {
                    $ev = $evalScoreForProject($p->id, $v);
                    $provMap[$pid]['projects_count']++;
                    $provMap[$pid]['_progress_sum'] += (float) $p->progress_pct;
                    $provMap[$pid]['_eff_sum'] += $ev['score'];
                    $provMap[$pid]['_eff_count']++;
                    $provMap[$pid]['jobs_created'] += $ev['jobs'];
                    if ($ev['source'] === 'evaluation') {
                        $provMap[$pid]['has_eval'] = true;
                    }
                }
            }
        }

        $provinces = [];
        foreach ($provMap as $row) {
            $kCount = count($row['kamar_set']);
            $rCount = count($row['regions_set']);
            $provinces[] = [
                'id' => $row['id'],
                'name' => $row['name'],
                'subtitle' => "{$rCount} منطقه • {$kCount} راهبر (کمربسته)",
                'villages_count' => $row['villages_count'],
                'projects_count' => $row['projects_count'],
                'kamarbasteh_count' => $kCount,
                'regions_count' => $rCount,
                'avg_progress_pct' => $row['projects_count'] > 0
                    ? round($row['_progress_sum'] / $row['projects_count'], 1)
                    : 0.0,
                'effectiveness_score' => $row['_eff_count'] > 0
                    ? round($row['_eff_sum'] / $row['_eff_count'], 1)
                    : 0.0,
                'effectiveness_source' => $row['has_eval'] ? 'evaluation' : 'composite_score',
                'jobs_created' => $row['jobs_created'],
            ];
        }

        // 4. Cities / Counties
        $cityMap = [];
        foreach ($villages as $v) {
            $cid = $v->county_id ?: (100000 + $v->province_id);
            $cName = $v->county?->name ?? 'بخش مرکزی ' . ($v->province?->name ?? '');
            $cityMap[$cid] ??= [
                'id' => $cid,
                'name' => $cName,
                'subtitle' => 'استان ' . ($v->province?->name ?? '—'),
                'villages_count' => 0,
                'projects_count' => 0,
                '_progress_sum' => 0.0,
                '_eff_sum' => 0.0,
                '_eff_count' => 0,
                'has_eval' => false,
                'jobs_created' => 0,
            ];

            $cityMap[$cid]['villages_count']++;
            $vProjects = $projectsByVillage->get($v->id, collect());
            if ($vProjects->isEmpty()) {
                $cityMap[$cid]['_eff_sum'] += (float) $v->composite_score;
                $cityMap[$cid]['_eff_count']++;
            } else {
                foreach ($vProjects as $p) {
                    $ev = $evalScoreForProject($p->id, $v);
                    $cityMap[$cid]['projects_count']++;
                    $cityMap[$cid]['_progress_sum'] += (float) $p->progress_pct;
                    $cityMap[$cid]['_eff_sum'] += $ev['score'];
                    $cityMap[$cid]['_eff_count']++;
                    $cityMap[$cid]['jobs_created'] += $ev['jobs'];
                    if ($ev['source'] === 'evaluation') {
                        $cityMap[$cid]['has_eval'] = true;
                    }
                }
            }
        }

        $cities = [];
        foreach ($cityMap as $row) {
            $cities[] = [
                'id' => $row['id'],
                'name' => $row['name'],
                'subtitle' => $row['subtitle'],
                'villages_count' => $row['villages_count'],
                'projects_count' => $row['projects_count'],
                'avg_progress_pct' => $row['projects_count'] > 0
                    ? round($row['_progress_sum'] / $row['projects_count'], 1)
                    : 0.0,
                'effectiveness_score' => $row['_eff_count'] > 0
                    ? round($row['_eff_sum'] / $row['_eff_count'], 1)
                    : 0.0,
                'effectiveness_source' => $row['has_eval'] ? 'evaluation' : 'composite_score',
                'jobs_created' => $row['jobs_created'],
            ];
        }

        $sortDefault = fn (array $a, array $b) => $b['effectiveness_score'] <=> $a['effectiveness_score']
            ?: $b['avg_progress_pct'] <=> $a['avg_progress_pct']
            ?: $b['projects_count'] <=> $a['projects_count'];

        usort($companies, $sortDefault);
        usort($kamarbastehs, $sortDefault);
        usort($provinces, $sortDefault);
        usort($cities, $sortDefault);

        return [
            'is_public' => $isPublic,
            'generated_at' => now()->toIso8601String(),
            'summary' => [
                'top_company' => $companies[0]['name'] ?? null,
                'top_kamarbasteh' => $kamarbastehs[0]['name'] ?? null,
                'top_province' => $provinces[0]['name'] ?? null,
                'top_city' => $cities[0]['name'] ?? null,
            ],
            'companies' => $companies,
            'kamarbastehs' => $kamarbastehs,
            'provinces' => $provinces,
            'cities' => $cities,
        ];
    }

    private function sanitizeKamarName(string $name, bool $isPublic): string
    {
        if (! $isPublic) {
            return $name;
        }
        // Public view shows clean name without internal credentials or parenthetical notes
        return trim(preg_replace('/\s*\(.*?\)\s*/u', ' ', $name) ?? $name);
    }

    private function sectorLabel(?string $sector): string
    {
        return match ($sector) {
            'agriculture' => 'کشاورزی',
            'livestock' => 'دامپروری',
            'fisheries' => 'شیلات',
            'tourism' => 'گردشگری',
            default => 'تخصصی',
        };
    }
}
