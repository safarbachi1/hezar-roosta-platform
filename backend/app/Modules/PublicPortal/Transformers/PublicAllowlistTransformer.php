<?php

namespace App\Modules\PublicPortal\Transformers;

use App\Modules\Projects\Models\Project;
use App\Modules\PublicPortal\Models\PublicFeedback;
use App\Modules\Villages\Models\Village;

class PublicAllowlistTransformer
{
    public static function village(Village $village): array
    {
        return [
            'id' => $village->id,
            'code' => $village->code,
            'name' => $village->name,
            'province_id' => $village->province_id,
            'province_name' => $village->province?->name,
            'county_name' => $village->county?->name,
            'lat' => $village->lat,
            'lng' => $village->lng,
            'population' => $village->population,
            'active_workforce' => $village->active_workforce,
            'water_status' => $village->water_status,
            'water_score' => $village->water_score,
            'infrastructure_score' => $village->infrastructure_score,
            'agriculture_capacity' => $village->agriculture_capacity,
            'livestock_capacity' => $village->livestock_capacity,
            'fisheries_capacity' => $village->fisheries_capacity,
            'tourism_capacity' => $village->tourism_capacity,
            'market_access' => $village->market_access,
            'social_readiness' => $village->social_readiness,
            'primary_sector' => $village->primary_sector,
            'selection_status' => $village->selection_status,
            'workflow_stage' => $village->workflow_stage,
            'target_company_name' => $village->targetCompany?->name,
            'general_human_score' => $village->general_human_score,
            'special_human_score' => $village->special_human_score,
            'public_elements_count' => $village->elements_count ?? ($village->relationLoaded('elements') ? $village->elements->count() : 0),
            'composite_score' => $village->composite_score,
            'is_demo' => $village->is_demo,
        ];
    }

    /**
     * Strict allowlist for public projects: NO budget_rial, spent_rial, contracts, PII, or internal notes.
     */
    public static function project(Project $project): array
    {
        return [
            'id' => $project->id,
            'code' => $project->code,
            'title' => $project->title,
            'objectives' => $project->objectives,
            'sector' => $project->sector,
            'status' => $project->status,
            'progress_pct' => $project->progress_pct,
            'company_name' => $project->company?->name,
            'village_id' => $project->village_id,
            'village_name' => $project->village?->name,
            'province_id' => $project->village?->province_id,
            'province_name' => $project->village?->province?->name,
            'lat' => $project->village?->lat,
            'lng' => $project->village?->lng,
            'start_date' => $project->start_date?->format('Y-m-d'),
            'end_date' => $project->end_date?->format('Y-m-d'),
            'is_demo' => $project->is_demo,
        ];
    }

    public static function feedbackTracking(PublicFeedback $feedback): array
    {
        return [
            'tracking_code' => $feedback->tracking_code,
            'category' => $feedback->category,
            'status' => $feedback->status,
            'village_name' => $feedback->village?->name,
            'project_title' => $feedback->project?->title,
            'assigned_company' => $feedback->assignedCompany?->name,
            'public_response' => $feedback->public_response,
            'created_at' => $feedback->created_at?->toIso8601String(),
            'updated_at' => $feedback->updated_at?->toIso8601String(),
        ];
    }
}
