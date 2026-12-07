<?php

namespace App\Support;

use App\Models\User;
use App\Modules\IAM\Models\UserRoleAssignment;
use App\Modules\Projects\Models\Project;
use App\Modules\Support\Models\Ticket;
use App\Modules\Villages\Models\Village;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

class AbacScope
{
    public readonly User $user;
    /** @var Collection<int, UserRoleAssignment> */
    public readonly Collection $assignments;
    /** @var array<int, string> */
    public readonly array $roles;
    /** @var array<int, string> */
    public readonly array $permissions;
    /** @var array<int, int> */
    public readonly array $companyIds;
    /** @var array<int, int> */
    public readonly array $provinceIds;
    /** @var array<int, int> */
    public readonly array $villageIds;
    /** @var array<int, int> */
    public readonly array $projectIds;
    public readonly bool $holdingWide;

    private function __construct(User $user)
    {
        $this->user = $user;
        $this->assignments = $user->activeRoleAssignments()->get();

        $roles = [];
        $permissions = [];
        $companyIds = [];
        $provinceIds = [];
        $villageIds = [];
        $projectIds = [];
        $holdingWide = false;

        foreach ($this->assignments as $assignment) {
            if (! $assignment->role) {
                continue;
            }
            $roleName = $assignment->role->name;
            $roles[] = $roleName;

            foreach ($assignment->role->permissions as $perm) {
                $permissions[] = $perm->name;
            }

            if (
                in_array($roleName, ['holding_admin', 'holding_exec'], true)
                && $assignment->company_id === null
                && $assignment->province_id === null
                && $assignment->village_id === null
                && $assignment->project_id === null
            ) {
                $holdingWide = true;
            }

            // Unscoped support_agent or evaluator at holding level
            if (
                in_array($roleName, ['support_agent', 'evaluator'], true)
                && $assignment->company_id === null
                && $assignment->province_id === null
                && $assignment->village_id === null
                && $assignment->project_id === null
            ) {
                $holdingWide = true;
            }

            if ($assignment->company_id !== null) {
                $companyIds[] = (int) $assignment->company_id;
            }
            if ($assignment->province_id !== null) {
                $provinceIds[] = (int) $assignment->province_id;
            }
            if ($assignment->village_id !== null) {
                $villageIds[] = (int) $assignment->village_id;
            }
            if ($assignment->project_id !== null) {
                $projectIds[] = (int) $assignment->project_id;
            }
        }

        $this->roles = array_values(array_unique($roles));
        $this->permissions = array_values(array_unique($permissions));
        $this->companyIds = array_values(array_unique($companyIds));
        $this->provinceIds = array_values(array_unique($provinceIds));
        $this->villageIds = array_values(array_unique($villageIds));
        $this->projectIds = array_values(array_unique($projectIds));
        $this->holdingWide = $holdingWide;
    }

    public static function forUser(User $user): self
    {
        return new self($user);
    }

    public function hasRole(string|array $roles): bool
    {
        $targets = is_array($roles) ? $roles : [$roles];

        return count(array_intersect($this->roles, $targets)) > 0;
    }

    public function hasPermission(string $permission): bool
    {
        if ($this->hasRole('holding_admin')) {
            return true;
        }

        return in_array($permission, $this->permissions, true);
    }

    public function isHoldingWide(): bool
    {
        return $this->holdingWide;
    }

    public function canViewFinancials(): bool
    {
        if ($this->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm', 'supervisor', 'evaluator'])) {
            return true;
        }

        return $this->hasPermission('projects.view_financials');
    }

    public function canViewConfidentialProjects(): bool
    {
        return $this->hasRole([
            'holding_admin',
            'holding_exec',
            'company_ceo',
            'company_pm',
            'supervisor',
            'evaluator',
        ]) || $this->hasPermission('projects.view_confidential');
    }

    public function applyProjectScope(Builder $query): Builder
    {
        if ($this->holdingWide && $this->hasRole(['holding_admin', 'holding_exec', 'evaluator'])) {
            return $query;
        }

        if (! $this->canViewConfidentialProjects()) {
            $query->where('projects.classification', '!=', 'confidential');
        }

        if ($this->holdingWide) {
            return $query;
        }

        $userId = $this->user->id;
        $companyIds = $this->companyIds;
        $provinceIds = $this->provinceIds;
        $villageIds = $this->villageIds;
        $projectIds = $this->projectIds;

        return $query->where(function (Builder $sub) use ($userId, $companyIds, $provinceIds, $villageIds, $projectIds) {
            $hasCondition = false;

            if (! empty($companyIds)) {
                $sub->orWhereIn('projects.company_id', $companyIds);
                $hasCondition = true;
            }
            if (! empty($provinceIds)) {
                $sub->orWhereHas('village', function (Builder $vq) use ($provinceIds) {
                    $vq->whereIn('province_id', $provinceIds);
                });
                $hasCondition = true;
            }
            if (! empty($villageIds)) {
                $sub->orWhereIn('projects.village_id', $villageIds);
                $hasCondition = true;
            }
            if (! empty($projectIds)) {
                $sub->orWhereIn('projects.id', $projectIds);
                $hasCondition = true;
            }

            // Direct project actors always see their explicitly assigned projects
            $sub->orWhere('projects.manager_id', $userId)
                ->orWhere('projects.executor_id', $userId)
                ->orWhere('projects.supervisor_id', $userId);
        });
    }

    public function canAccessProject(Project $project): bool
    {
        if ($this->holdingWide && $this->hasRole(['holding_admin', 'holding_exec', 'evaluator'])) {
            return true;
        }

        if ($project->classification === 'confidential' && ! $this->canViewConfidentialProjects()) {
            // Even if in province/village, confidential projects require clearance or direct assignment
            $isDirectActor = in_array($this->user->id, [$project->manager_id, $project->executor_id, $project->supervisor_id], true)
                || in_array($project->id, $this->projectIds, true);
            if (! $isDirectActor) {
                return false;
            }
        }

        if ($this->holdingWide) {
            return true;
        }

        if (in_array($this->user->id, [$project->manager_id, $project->executor_id, $project->supervisor_id], true)) {
            return true;
        }
        if (in_array($project->id, $this->projectIds, true)) {
            return true;
        }
        if (! empty($this->companyIds) && in_array((int) $project->company_id, $this->companyIds, true)) {
            return true;
        }
        if (! empty($this->villageIds) && in_array((int) $project->village_id, $this->villageIds, true)) {
            return true;
        }
        if (! empty($this->provinceIds)) {
            $village = $project->relationLoaded('village') ? $project->village : $project->village()->first();
            if ($village && in_array((int) $village->province_id, $this->provinceIds, true)) {
                return true;
            }
        }

        return false;
    }

    public function applyVillageScope(Builder $query): Builder
    {
        if ($this->holdingWide || $this->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm', 'supervisor', 'evaluator', 'support_agent'])) {
            return $query;
        }

        $provinceIds = $this->provinceIds;
        $villageIds = $this->villageIds;
        $userId = $this->user->id;

        if (empty($provinceIds) && empty($villageIds)) {
            // Executor can see villages of their projects
            return $query->whereHas('projects', function (Builder $pq) use ($userId) {
                $pq->where('executor_id', $userId)
                    ->orWhere('manager_id', $userId)
                    ->orWhere('supervisor_id', $userId);
            });
        }

        return $query->where(function (Builder $sub) use ($provinceIds, $villageIds) {
            if (! empty($provinceIds)) {
                $sub->orWhereIn('villages.province_id', $provinceIds);
            }
            if (! empty($villageIds)) {
                $sub->orWhereIn('villages.id', $villageIds);
            }
        });
    }

    public function canAccessVillage(Village $village): bool
    {
        if ($this->holdingWide || $this->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm', 'supervisor', 'evaluator', 'support_agent'])) {
            return true;
        }

        if (! empty($this->provinceIds) && in_array((int) $village->province_id, $this->provinceIds, true)) {
            return true;
        }
        if (! empty($this->villageIds) && in_array((int) $village->id, $this->villageIds, true)) {
            return true;
        }

        return $village->projects()
            ->where(function ($q) {
                $q->where('executor_id', $this->user->id)
                    ->orWhere('manager_id', $this->user->id)
                    ->orWhere('supervisor_id', $this->user->id);
            })
            ->exists();
    }

    public function applyTicketScope(Builder $query): Builder
    {
        if ($this->holdingWide || $this->hasRole(['holding_admin', 'holding_exec', 'support_agent'])) {
            return $query;
        }

        $userId = $this->user->id;
        $companyIds = $this->companyIds;
        $provinceIds = $this->provinceIds;

        return $query->where(function (Builder $sub) use ($userId, $companyIds, $provinceIds) {
            $sub->orWhere('tickets.created_by', $userId)
                ->orWhere('tickets.assignee_id', $userId);

            if (! empty($companyIds)) {
                $sub->orWhereIn('tickets.company_id', $companyIds);
            }
            if (! empty($provinceIds)) {
                $sub->orWhereIn('tickets.province_id', $provinceIds);
            }
        });
    }

    public function canAccessTicket(Ticket $ticket): bool
    {
        if ($this->holdingWide || $this->hasRole(['holding_admin', 'holding_exec', 'support_agent'])) {
            return true;
        }

        if ($ticket->created_by === $this->user->id || $ticket->assignee_id === $this->user->id) {
            return true;
        }
        if ($ticket->company_id && in_array((int) $ticket->company_id, $this->companyIds, true)) {
            return true;
        }
        if ($ticket->province_id && in_array((int) $ticket->province_id, $this->provinceIds, true)) {
            return true;
        }

        return false;
    }

    public function toArray(): array
    {
        return [
            'holding_wide' => $this->holdingWide,
            'roles' => $this->roles,
            'permissions' => $this->permissions,
            'company_ids' => $this->companyIds,
            'province_ids' => $this->provinceIds,
            'village_ids' => $this->villageIds,
            'project_ids' => $this->projectIds,
        ];
    }
}
