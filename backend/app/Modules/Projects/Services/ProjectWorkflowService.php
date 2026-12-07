<?php

namespace App\Modules\Projects\Services;

use App\Models\User;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectStatusHistory;
use App\Support\AbacScope;
use App\Support\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProjectWorkflowService
{
    public const TRANSITIONS = [
        'submit' => [
            'from' => ['draft', 'revision_requested'],
            'to' => 'submitted',
            'roles' => ['company_pm', 'company_ceo', 'holding_admin', 'holding_exec'],
        ],
        'review' => [
            'from' => ['submitted'],
            'to' => 'under_review',
            'roles' => ['holding_exec', 'holding_admin', 'company_ceo', 'supervisor'],
        ],
        'approve' => [
            'from' => ['submitted', 'under_review'],
            'to' => 'approved',
            'roles' => ['holding_exec', 'holding_admin', 'company_ceo', 'supervisor'],
        ],
        'reject' => [
            'from' => ['submitted', 'under_review'],
            'to' => 'rejected',
            'roles' => ['holding_exec', 'holding_admin', 'company_ceo'],
        ],
        'start' => [
            'from' => ['approved'],
            'to' => 'in_progress',
            'roles' => ['company_pm', 'company_ceo', 'executor', 'holding_admin', 'holding_exec'],
        ],
        'pause' => [
            'from' => ['in_progress'],
            'to' => 'paused',
            'roles' => ['supervisor', 'company_ceo', 'holding_exec', 'holding_admin'],
        ],
        'resume' => [
            'from' => ['paused', 'revision_requested'],
            'to' => 'in_progress',
            'roles' => ['supervisor', 'company_ceo', 'holding_exec', 'holding_admin'],
        ],
        'request_revision' => [
            'from' => ['submitted', 'under_review', 'in_progress', 'paused'],
            'to' => 'revision_requested',
            'roles' => ['supervisor', 'company_ceo', 'holding_exec', 'holding_admin'],
        ],
        'complete' => [
            'from' => ['in_progress'],
            'to' => 'completed',
            'roles' => ['supervisor', 'company_ceo', 'holding_exec', 'holding_admin'],
        ],
    ];

    /**
     * @return array{ok: bool, code?: string, message?: string, status?: int, project?: Project}
     */
    public function transition(
        Project $project,
        string $action,
        User $actor,
        AbacScope $scope,
        ?string $reason = null,
        ?Request $request = null
    ): array {
        if (! isset(self::TRANSITIONS[$action])) {
            return [
                'ok' => false,
                'code' => 'INVALID_TRANSITION_ACTION',
                'message' => 'عملیات تغییر وضعیت نامعتبر است.',
                'status' => 422,
            ];
        }

        $spec = self::TRANSITIONS[$action];

        if (! in_array($project->status, $spec['from'], true)) {
            return [
                'ok' => false,
                'code' => 'INVALID_WORKFLOW_STATE',
                'message' => "امکان اجرای '{$action}' از وضعیت فعلی '{$project->status}' وجود ندارد.",
                'status' => 422,
            ];
        }

        // Separation of Duties (SoD): executor cannot approve or finalize their own project
        if (in_array($action, ['approve', 'complete'], true) && $project->executor_id === $actor->id) {
            AuditLogger::log('sod.violation', $actor->id, 'project', $project->id, ['action' => $action], $request, 403);

            return [
                'ok' => false,
                'code' => 'SOD_VIOLATION',
                'message' => 'نقض تفکیک وظایف: مجری پروژه نمی‌تواند طرح خود را تصویب یا نهایی کند.',
                'status' => 403,
            ];
        }

        // Role check (allow manager_id to submit)
        $hasRole = $scope->hasRole($spec['roles'])
            || ($action === 'submit' && $project->manager_id === $actor->id);
        if (! $hasRole) {
            return [
                'ok' => false,
                'code' => 'FORBIDDEN_ROLE',
                'message' => 'نقش شما مجوز اجرای این تغییر وضعیت را ندارد.',
                'status' => 403,
            ];
        }

        // OD-02: Budget threshold requiring Holding Executive/Admin approval
        $threshold = (int) config('hezar_roosta.governance.holding_budget_threshold_rial', 5000000000);
        if ($action === 'approve' && $project->budget_rial > $threshold && ! $scope->hasRole(['holding_exec', 'holding_admin'])) {
            return [
                'ok' => false,
                'code' => 'HOLDING_APPROVAL_REQUIRED',
                'message' => 'پروژه‌های با بودجه بیش از سقف مصوب شرکت تابعه نیازمند تصویب هلدینگ هستند.',
                'status' => 403,
            ];
        }

        $updated = DB::transaction(function () use ($project, $action, $spec, $actor, $reason, $request) {
            $fromStatus = $project->status;
            $toStatus = $spec['to'];

            $updates = [
                'status' => $toStatus,
                'record_version' => $project->record_version + 1,
            ];
            if ($toStatus === 'completed') {
                $updates['progress_pct'] = 100.0;
            }

            $project->update($updates);

            ProjectStatusHistory::create([
                'project_id' => $project->id,
                'from_status' => $fromStatus,
                'to_status' => $toStatus,
                'action' => $action,
                'actor_id' => $actor->id,
                'reason' => $reason,
                'metadata' => ['record_version' => $project->record_version],
                'created_at' => now(),
            ]);

            AuditLogger::log('project.transition', $actor->id, 'project', $project->id, [
                'action' => $action,
                'from_status' => $fromStatus,
                'to_status' => $toStatus,
                'reason' => $reason,
            ], $request, 200);

            return $project->fresh(['company', 'village.province', 'statusHistories']);
        });

        return [
            'ok' => true,
            'project' => $updated,
        ];
    }
}
