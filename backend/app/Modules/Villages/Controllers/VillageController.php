<?php

namespace App\Modules\Villages\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Villages\Models\Village;
use App\Modules\Villages\Models\VillageReview;
use App\Modules\Villages\Services\VillageScoringService;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VillageController extends Controller
{
    public function __construct(private readonly VillageScoringService $scoringService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $query = Village::query()->with([
            'province:id,name,code',
            'county:id,name',
            'assignedKamarbasteh:id,name',
            'targetCompany:id,name,sector',
        ]);
        $scope->applyVillageScope($query);

        if ($provinceId = $request->input('province_id')) {
            if (! $scope->isHoldingWide() && ! empty($scope->provinceIds) && ! in_array((int) $provinceId, $scope->provinceIds, true)) {
                return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به روستاهای استان دیگر مجاز نیست.', [], 403);
            }
            $query->where('province_id', (int) $provinceId);
        }

        if ($county = $request->input('county')) {
            if (is_numeric($county)) {
                $query->where('county_id', (int) $county);
            } else {
                $query->whereHas('county', fn ($q) => $q->where('name', 'like', "%{$county}%"));
            }
        }

        if ($sector = $request->input('sector')) {
            $query->where('primary_sector', $sector);
        }

        if ($minScore = $request->input('min_score')) {
            $query->where('composite_score', '>=', (float) $minScore);
        }

        if ($status = $request->input('status')) {
            $query->where('selection_status', $status);
        }

        if ($workflowStage = $request->input('workflow_stage')) {
            $query->where('workflow_stage', $workflowStage);
        }

        if ($q = $request->input('q')) {
            $query->where(function ($sub) use ($q) {
                $sub->where('name', 'like', "%{$q}%")
                    ->orWhere('code', 'like', "%{$q}%");
            });
        }

        $villages = $query->orderByDesc('composite_score')->paginate((int) $request->input('per_page', 20));

        return ApiResponse::success($villages->items(), [
            'page' => $villages->currentPage(),
            'per_page' => $villages->perPage(),
            'total' => $villages->total(),
            'is_demo' => true,
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'provincial_rep', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ثبت شناسنامه روستا را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'province_id' => ['required', 'integer', 'exists:provinces,id'],
            'county_id' => ['nullable', 'integer', 'exists:counties,id'],
            'name' => ['required', 'string', 'max:120'],
            'code' => ['required', 'string', 'max:32', 'unique:villages,code'],
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
            'population' => ['required', 'integer', 'min:1'],
            'active_workforce' => ['required', 'integer', 'min:0'],
            'water_status' => ['required', 'in:abundant,moderate,scarce,critical'],
            'water_score' => ['required', 'numeric', 'between:0,100'],
            'infrastructure_score' => ['required', 'numeric', 'between:0,100'],
            'agriculture_capacity' => ['numeric', 'between:0,100'],
            'livestock_capacity' => ['numeric', 'between:0,100'],
            'fisheries_capacity' => ['numeric', 'between:0,100'],
            'tourism_capacity' => ['numeric', 'between:0,100'],
            'market_access' => ['numeric', 'between:0,100'],
            'social_readiness' => ['numeric', 'between:0,100'],
            'environmental_limits' => ['nullable', 'array'],
            'primary_sector' => ['required', 'in:agriculture,livestock,fisheries,tourism'],
            'selection_status' => ['sometimes', 'in:candidate,shortlisted,selected,rejected'],
            'data_source' => ['sometimes', 'string', 'max:128'],
            'classification' => ['sometimes', 'in:public,internal,confidential'],
        ]);

        if (! $scope->isHoldingWide() && ! empty($scope->provinceIds) && ! in_array((int) $validated['province_id'], $scope->provinceIds, true)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ثبت روستا فقط در استان تحت پوشش شما مجاز است.', [], 403);
        }

        $village = Village::create(array_merge($validated, [
            'recorded_at' => now(),
            'recorded_by' => $request->user()->id,
            'is_demo' => false,
        ]));

        $scoreResult = $this->scoringService->recalculate($village);
        AuditLogger::log('village.created', $request->user()->id, 'village', $village->id, ['code' => $village->code], $request, 201);

        return ApiResponse::success([
            'village' => $village->fresh(['province', 'county']),
            'scoring' => $scoreResult,
        ], [], 201);
    }

    public function show(Request $request, int $id): JsonResponse
    {
        $village = Village::with(['province', 'county', 'reviews.user:id,name,username'])->findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessVillage($village)) {
            AuditLogger::log('scope.denied', $request->user()->id, 'village', $village->id, [], $request, 403);

            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این روستا خارج از محدوده مجاز شماست.', [], 403);
        }

        return ApiResponse::success($village);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $village = Village::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessVillage($village) || ! $scope->hasRole(['holding_admin', 'holding_exec', 'provincial_rep', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ویرایش این روستا را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'population' => ['sometimes', 'integer', 'min:1'],
            'active_workforce' => ['sometimes', 'integer', 'min:0'],
            'water_status' => ['sometimes', 'in:abundant,moderate,scarce,critical'],
            'water_score' => ['sometimes', 'numeric', 'between:0,100'],
            'infrastructure_score' => ['sometimes', 'numeric', 'between:0,100'],
            'agriculture_capacity' => ['sometimes', 'numeric', 'between:0,100'],
            'livestock_capacity' => ['sometimes', 'numeric', 'between:0,100'],
            'fisheries_capacity' => ['sometimes', 'numeric', 'between:0,100'],
            'tourism_capacity' => ['sometimes', 'numeric', 'between:0,100'],
            'market_access' => ['sometimes', 'numeric', 'between:0,100'],
            'social_readiness' => ['sometimes', 'numeric', 'between:0,100'],
            'environmental_limits' => ['sometimes', 'array'],
            'primary_sector' => ['sometimes', 'in:agriculture,livestock,fisheries,tourism'],
            'selection_status' => ['sometimes', 'in:candidate,shortlisted,selected,rejected'],
            'validation_status' => ['sometimes', 'in:draft,verified,audited'],
        ]);

        $village->update($validated);
        $scoreResult = $this->scoringService->recalculate($village);
        AuditLogger::log('village.updated', $request->user()->id, 'village', $village->id, [], $request, 200);

        return ApiResponse::success([
            'village' => $village->fresh(['province', 'county']),
            'scoring' => $scoreResult,
        ]);
    }

    public function recalculateScore(Request $request, int $id): JsonResponse
    {
        $village = Village::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessVillage($village)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این روستا مجاز نیست.', [], 403);
        }

        $result = $this->scoringService->recalculate($village, true);
        AuditLogger::log('village.score_recalculated', $request->user()->id, 'village', $village->id, [
            'composite_score' => $result['composite_score'],
        ], $request, 200);

        return ApiResponse::success($result);
    }

    public function storeReview(Request $request, int $id): JsonResponse
    {
        $village = Village::findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessVillage($village)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'ثبت نظر برای روستای خارج از محدوده شما مجاز نیست.', [], 403);
        }

        $validated = $request->validate([
            'reviewer_role' => ['nullable', 'in:provincial_rep,village_lead,expert'],
            'rating' => ['required', 'integer', 'between:1,100'],
            'comment' => ['required', 'string', 'min:3'],
            'recommendation' => ['required', 'in:approve,conditional,reject'],
        ]);

        $reviewerRole = $validated['reviewer_role']
            ?? ($scope->hasRole('village_lead') ? 'village_lead' : ($scope->hasRole('provincial_rep') ? 'provincial_rep' : 'expert'));

        $review = VillageReview::create([
            'village_id' => $village->id,
            'user_id' => $request->user()->id,
            'reviewer_role' => $reviewerRole,
            'rating' => $validated['rating'],
            'comment' => $validated['comment'],
            'recommendation' => $validated['recommendation'],
            'is_demo' => false,
        ]);

        AuditLogger::log('village.review_added', $request->user()->id, 'village_review', $review->id, [
            'village_id' => $village->id,
            'recommendation' => $review->recommendation,
        ], $request, 201);

        return ApiResponse::success($review->load('user:id,name,username'), [], 201);
    }
}
