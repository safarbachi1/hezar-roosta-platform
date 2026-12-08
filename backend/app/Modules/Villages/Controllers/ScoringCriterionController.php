<?php

namespace App\Modules\Villages\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Villages\Models\ScoringCriterion;
use App\Modules\Villages\Models\Village;
use App\Modules\Villages\Services\VillageScoringService;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ScoringCriterionController extends Controller
{
    public function __construct(private readonly VillageScoringService $scoringService)
    {
    }

    public function index(): JsonResponse
    {
        $criteria = ScoringCriterion::query()->orderBy('id')->get();

        return ApiResponse::success($criteria, [
            'total_weight_pct' => (float) $criteria->where('is_active', true)->sum('weight_pct'),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'تغییر وزن شاخص‌های امتیازدهی فقط برای هلدینگ مجاز است.', [], 403);
        }

        $validated = $request->validate([
            'criteria' => ['required', 'array', 'min:1'],
            'criteria.*.key' => ['required', 'string', 'max:64'],
            'criteria.*.label' => ['sometimes', 'string', 'max:120'],
            'criteria.*.weight_pct' => ['required', 'numeric', 'between:0,100'],
            'criteria.*.formula_type' => ['sometimes', 'in:linear,threshold,max_sector'],
            'criteria.*.formula_params' => ['nullable', 'array'],
            'criteria.*.is_active' => ['sometimes', 'boolean'],
            'recalculate_all' => ['sometimes', 'boolean'],
        ]);

        $activeSum = collect($validated['criteria'])
            ->filter(fn ($item) => (bool) ($item['is_active'] ?? true))
            ->sum(fn ($item) => (float) $item['weight_pct']);

        if (abs($activeSum - 100.0) > 0.5) {
            return ApiResponse::error(
                'INVALID_WEIGHT_SUM',
                "مجموع وزن شاخص‌های فعال باید دقیقاً ۱۰۰٪ باشد (مجموع فعلی: {$activeSum}٪).",
                ['total_weight_pct' => $activeSum],
                422
            );
        }

        foreach ($validated['criteria'] as $item) {
            ScoringCriterion::updateOrCreate(
                ['key' => $item['key']],
                [
                    'label' => $item['label'] ?? $item['key'],
                    'weight_pct' => $item['weight_pct'],
                    'formula_type' => $item['formula_type'] ?? 'linear',
                    'formula_params' => $item['formula_params'] ?? null,
                    'is_active' => $item['is_active'] ?? true,
                    'updated_by' => $request->user()->id,
                ]
            );
        }

        $recalculated = 0;
        if ($request->boolean('recalculate_all', true)) {
            foreach (Village::all() as $village) {
                $this->scoringService->recalculate($village, true);
                $recalculated++;
            }
        }

        AuditLogger::log('scoring_criteria.updated', $request->user()->id, 'scoring_criterion', null, [
            'recalculated_villages' => $recalculated,
        ], $request, 200);

        $all = ScoringCriterion::query()->orderBy('id')->get();

        return ApiResponse::success($all, [
            'recalculated_villages' => $recalculated,
            'total_weight_pct' => (float) $all->where('is_active', true)->sum('weight_pct'),
        ]);
    }
}
