<?php

namespace App\Modules\Projects\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectMilestone;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MilestoneController extends Controller
{
    public function index(Request $request, int $id): JsonResponse
    {
        $project = Project::findOrFail($id);
        $scope = AbacScope::forUser($request->user());
        if (! $scope->canAccessProject($project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به نقاط عطف این پروژه مجاز نیست.', [], 403);
        }

        $milestones = $project->milestones()->orderBy('id')->get();

        return ApiResponse::success($milestones);
    }

    public function store(Request $request, int $id): JsonResponse
    {
        $project = Project::findOrFail($id);
        $scope = AbacScope::forUser($request->user());
        if (! $scope->canAccessProject($project) || ! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز افزودن نقطه عطف برای این پروژه را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'description' => ['nullable', 'string'],
            'weight_pct' => ['required', 'numeric', 'between:0,100'],
            'target_date' => ['nullable', 'date'],
        ]);

        $milestone = ProjectMilestone::create([
            'project_id' => $project->id,
            'title' => $validated['title'],
            'description' => $validated['description'] ?? null,
            'weight_pct' => $validated['weight_pct'],
            'target_date' => $validated['target_date'] ?? null,
            'status' => 'pending',
            'progress_pct' => 0,
            'record_version' => 1,
            'is_demo' => false,
        ]);

        return ApiResponse::success($milestone, [], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $milestone = ProjectMilestone::with('project')->findOrFail($id);
        $scope = AbacScope::forUser($request->user());

        if (! $scope->canAccessProject($milestone->project)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به این نقطه عطف مجاز نیست.', [], 403);
        }

        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:200'],
            'status' => ['sometimes', 'in:pending,in_progress,completed,delayed'],
            'progress_pct' => ['sometimes', 'numeric', 'between:0,100'],
        ]);

        if (($validated['status'] ?? null) === 'completed') {
            $validated['completed_at'] = now();
            $validated['progress_pct'] = 100.0;
        }

        $validated['record_version'] = $milestone->record_version + 1;
        $milestone->update($validated);

        return ApiResponse::success($milestone->fresh());
    }
}
