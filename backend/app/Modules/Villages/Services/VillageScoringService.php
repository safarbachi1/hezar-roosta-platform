<?php

namespace App\Modules\Villages\Services;

use App\Modules\Villages\Models\ScoringCriterion;
use App\Modules\Villages\Models\Village;

class VillageScoringService
{
    public function recalculate(Village $village, bool $persist = true): array
    {
        $criteria = ScoringCriterion::query()->where('is_active', true)->get();
        $totalWeight = (float) $criteria->sum('weight_pct');
        if ($totalWeight <= 0) {
            $totalWeight = 100.0;
        }

        $breakdown = [];
        $weightedSum = 0.0;

        foreach ($criteria as $criterion) {
            $rawScore = $this->evaluateCriterion($village, $criterion);
            $normalizedWeight = $criterion->weight_pct / $totalWeight;
            $contribution = round($rawScore * $normalizedWeight, 2);
            $weightedSum += $rawScore * $normalizedWeight;

            $breakdown[] = [
                'key' => $criterion->key,
                'label' => $criterion->label,
                'weight_pct' => (float) $criterion->weight_pct,
                'raw_score' => round($rawScore, 2),
                'weighted_contribution' => $contribution,
            ];
        }

        $compositeScore = round(min(100, max(0, $weightedSum)), 2);

        if ($persist) {
            $village->update(['composite_score' => $compositeScore]);
        }

        return [
            'village_id' => $village->id,
            'composite_score' => $compositeScore,
            'breakdown' => $breakdown,
        ];
    }

    private function evaluateCriterion(Village $village, ScoringCriterion $criterion): float
    {
        $params = $criterion->formula_params ?? [];

        return match ($criterion->key) {
            'population_workforce' => $this->scorePopulationWorkforce($village, $params),
            'water_soil' => $this->scoreWater($village, $params),
            'sector_capacity' => max(
                (float) $village->agriculture_capacity,
                (float) $village->livestock_capacity,
                (float) $village->fisheries_capacity,
                (float) $village->tourism_capacity
            ),
            'agriculture_capacity' => (float) $village->agriculture_capacity,
            'livestock_capacity' => (float) $village->livestock_capacity,
            'fisheries_capacity' => (float) $village->fisheries_capacity,
            'tourism_capacity' => (float) $village->tourism_capacity,
            'food_processing' => (float) ($village->environmental_limits['food_processing_capacity'] ?? 60),
            'infrastructure' => (float) $village->infrastructure_score,
            'market_access' => (float) $village->market_access,
            'social_readiness' => (float) $village->social_readiness,
            default => (float) ($village->environmental_limits['custom_scores'][$criterion->key] ?? $params['default_score'] ?? 55),
        };
    }

    private function scorePopulationWorkforce(Village $village, array $params): float
    {
        $targetPop = max(100, (int) ($params['target_population'] ?? 2500));
        $popScore = min(100.0, ($village->population / $targetPop) * 100.0);
        $workforceRatio = $village->population > 0
            ? min(100.0, (($village->active_workforce / $village->population) / 0.55) * 100.0)
            : 0.0;

        return (0.5 * $popScore) + (0.5 * $workforceRatio);
    }

    private function scoreWater(Village $village, array $params): float
    {
        $base = (float) $village->water_score;
        $criticalPenalty = (float) ($params['critical_penalty'] ?? 15);

        if ($village->water_status === 'critical') {
            return max(0.0, $base - $criticalPenalty);
        }

        return min(100.0, $base);
    }
}
