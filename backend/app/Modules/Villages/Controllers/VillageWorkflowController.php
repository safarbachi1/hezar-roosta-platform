<?php

namespace App\Modules\Villages\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Modules\IAM\Models\Organization;
use App\Modules\IAM\Models\SystemSetting;
use App\Modules\Villages\Models\CompanyIndicator;
use App\Modules\Villages\Models\Village;
use App\Modules\Villages\Models\VillageElement;
use App\Modules\Villages\Models\VillageElementType;
use App\Modules\Villages\Models\VillageProfile;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;

class VillageWorkflowController extends Controller
{
    public const STAGES = [
        'provincial_nominated',
        'assigned_to_kamarbasteh',
        'general_profile_submitted',
        'company_min_approved',
        'special_profile_submitted',
        'final_approved',
        'in_operations',
        'rejected',
    ];

    public function summary(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $query = Village::query();
        $scope->applyVillageScope($query);

        $counts = [];
        foreach (self::STAGES as $stage) {
            $counts[$stage] = (clone $query)->where('workflow_stage', $stage)->count();
        }

        $companies = Organization::query()
            ->where('type', 'company')
            ->where('is_active', true)
            ->orderBy('id')
            ->get(['id', 'name', 'sector']);

        $kamarbastehs = User::query()
            ->where('is_active', true)
            ->whereHas('roleAssignments.role', fn ($q) => $q->whereIn('slug', ['village_lead', 'kamarbasteh', 'expert', 'provincial_rep']))
            ->orderBy('name')
            ->get(['id', 'name', 'email']);

        return ApiResponse::success([
            'stage_counts' => $counts,
            'companies' => $companies,
            'kamarbastehs' => $kamarbastehs,
        ]);
    }

    public function indicatorsIndex(Request $request): JsonResponse
    {
        $query = CompanyIndicator::query()->with('organization:id,name,sector')->orderBy('stage')->orderBy('sort_order')->orderBy('id');

        if ($orgId = $request->input('organization_id')) {
            $query->where(function ($q) use ($orgId) {
                $q->where('organization_id', (int) $orgId)->orWhereNull('organization_id');
            });
        }
        if ($sector = $request->input('sector')) {
            $query->where('sector', $sector);
        }
        if ($stage = $request->input('stage')) {
            $query->where('stage', $stage);
        }
        if ($request->boolean('only_active', false)) {
            $query->where('is_active', true);
        }

        return ApiResponse::success($query->get());
    }

    public function indicatorsStore(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط مدیران هلدینگ یا شرکت‌های تخصصی مجاز به تعریف شاخص هستند.', [], 403);
        }

        $validated = $request->validate([
            'id' => ['nullable', 'integer', 'exists:company_indicators,id'],
            'organization_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'sector' => ['required', 'in:agriculture,livestock,fisheries,tourism'],
            'stage' => ['required', 'in:general,special'],
            'code' => ['required', 'string', 'max:64'],
            'title' => ['required', 'string', 'max:180'],
            'description' => ['nullable', 'string', 'max:600'],
            'max_score' => ['required', 'numeric', 'min:1', 'max:100'],
            'unit' => ['nullable', 'string', 'max:40'],
            'is_required' => ['boolean'],
            'is_active' => ['boolean'],
            'sort_order' => ['integer', 'min:0'],
        ]);

        if (! $scope->isHoldingWide() && ! empty($scope->organizationIds)) {
            $orgId = (int) ($validated['organization_id'] ?? $scope->organizationIds[0]);
            if (! in_array($orgId, $scope->organizationIds, true)) {
                return ApiResponse::error('FORBIDDEN_SCOPE', 'امکان تعریف شاخص برای شرکت دیگر وجود ندارد.', [], 403);
            }
            $validated['organization_id'] = $orgId;
        }

        $indicator = ! empty($validated['id'])
            ? CompanyIndicator::findOrFail($validated['id'])
            : new CompanyIndicator();

        $indicator->fill($validated);
        $indicator->created_by = $indicator->created_by ?? $request->user()->id;
        $indicator->is_demo = false;
        $indicator->save();

        AuditLogger::log('company_indicator.saved', $request->user()->id, 'company_indicator', $indicator->id, [
            'code' => $indicator->code,
            'max_score' => $indicator->max_score,
        ], $request, 200);

        return ApiResponse::success($indicator->fresh('organization:id,name,sector'));
    }

    public function indicatorsDestroy(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز حذف شاخص را ندارید.', [], 403);
        }

        $indicator = CompanyIndicator::findOrFail($id);
        if (! $scope->isHoldingWide() && $indicator->organization_id && ! in_array((int) $indicator->organization_id, $scope->organizationIds, true)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به شاخص شرکت دیگر مجاز نیست.', [], 403);
        }

        $indicator->delete();

        return ApiResponse::success(['deleted' => true, 'id' => $id]);
    }

    public function nominate(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'provincial_rep'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط نماینده استانی یا راهبر سامانه مجاز به ارسال روستا به مرکز است.', [], 403);
        }

        $validated = $request->validate([
            'village_ids' => ['required', 'array', 'min:1'],
            'village_ids.*' => ['integer', 'exists:villages,id'],
            'target_company_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'assigned_kamarbasteh_id' => ['nullable', 'integer', 'exists:users,id'],
        ]);

        $villages = Village::query()->whereIn('id', $validated['village_ids'])->get();
        $updated = [];

        foreach ($villages as $village) {
            if (! $scope->isHoldingWide() && ! empty($scope->provinceIds) && ! in_array((int) $village->province_id, $scope->provinceIds, true)) {
                return ApiResponse::error('FORBIDDEN_SCOPE', "روستای {$village->name} در استان تحت پوشش شما نیست.", [], 403);
            }

            $nextStage = ! empty($validated['assigned_kamarbasteh_id'])
                ? 'assigned_to_kamarbasteh'
                : 'provincial_nominated';

            $village->update([
                'workflow_stage' => $nextStage,
                'target_company_id' => $validated['target_company_id'] ?? $village->target_company_id,
                'assigned_kamarbasteh_id' => $validated['assigned_kamarbasteh_id'] ?? $village->assigned_kamarbasteh_id,
                'nominated_by' => $request->user()->id,
            ]);

            AuditLogger::log('village.nominated', $request->user()->id, 'village', $village->id, [
                'stage' => $nextStage,
            ], $request, 200);

            $updated[] = $village->id;
        }

        return ApiResponse::success([
            'nominated_count' => count($updated),
            'village_ids' => $updated,
        ]);
    }

    public function assignKamarbasteh(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'provincial_rep', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ارجاع پرونده به کمربسته را ندارید.', [], 403);
        }

        $village = Village::findOrFail($id);
        $validated = $request->validate([
            'assigned_kamarbasteh_id' => ['required', 'integer', 'exists:users,id'],
            'target_company_id' => ['nullable', 'integer', 'exists:organizations,id'],
        ]);

        $village->update([
            'assigned_kamarbasteh_id' => (int) $validated['assigned_kamarbasteh_id'],
            'target_company_id' => $validated['target_company_id'] ?? $village->target_company_id,
            'workflow_stage' => 'assigned_to_kamarbasteh',
        ]);

        AuditLogger::log('village.assigned_kamarbasteh', $request->user()->id, 'village', $village->id, $validated, $request, 200);

        return ApiResponse::success($village->fresh(['province:id,name', 'county:id,name', 'assignedKamarbasteh:id,name', 'targetCompany:id,name,sector']));
    }

    public function dossier(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $village = Village::with([
            'province:id,name,code',
            'county:id,name',
            'assignedKamarbasteh:id,name,email',
            'targetCompany:id,name,sector',
            'projects:id,village_id,code,title,status,physical_progress,budget_approved,company_id',
        ])->findOrFail($id);

        if (! $scope->isHoldingWide() && ! empty($scope->provinceIds) && ! in_array((int) $village->province_id, $scope->provinceIds, true)) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'دسترسی به پرونده این روستا مجاز نیست.', [], 403);
        }

        $companyId = $village->target_company_id;
        $generalIndicators = $this->resolveIndicators($companyId, $village->primary_sector, 'general');
        $specialIndicators = $this->resolveIndicators($companyId, $village->primary_sector, 'special');

        $generalProfile = VillageProfile::with(['filler:id,name', 'reviewer:id,name'])
            ->where('village_id', $village->id)
            ->where('profile_type', 'general')
            ->latest('id')
            ->first();

        $specialProfile = VillageProfile::with(['filler:id,name', 'reviewer:id,name'])
            ->where('village_id', $village->id)
            ->where('profile_type', 'special')
            ->latest('id')
            ->first();

        $elements = VillageElement::with(['elementType:id,key,title,unit_label,sector', 'introducer:id,name', 'approver:id,name'])
            ->where('village_id', $village->id)
            ->latest('id')
            ->get();

        $elementTypes = VillageElementType::query()
            ->where('is_active', true)
            ->orderBy('id')
            ->get();

        return ApiResponse::success([
            'village' => $village,
            'general_indicators' => $generalIndicators,
            'special_indicators' => $specialIndicators,
            'general_profile' => $generalProfile,
            'special_profile' => $specialProfile,
            'elements' => $elements,
            'element_types' => $elementTypes,
        ]);
    }

    public function aiScore(Request $request, int $id): JsonResponse
    {
        $village = Village::with(['province:id,name', 'county:id,name', 'targetCompany:id,name,sector'])->findOrFail($id);
        $validated = $request->validate([
            'profile_type' => ['required', 'in:general,special'],
            'human_scores' => ['nullable', 'array'],
            'details_json' => ['nullable', 'array'],
        ]);

        $indicators = $this->resolveIndicators($village->target_company_id, $village->primary_sector, $validated['profile_type']);
        $humanScores = $validated['human_scores'] ?? [];

        // Compute deterministic baseline AI scores per indicator
        $aiScores = [];
        $aiTotal = 0.0;
        $humanTotal = 0.0;

        foreach ($indicators as $ind) {
            $max = (float) $ind->max_score;
            $baseFactor = $this->computeVillageDomainFactor($village, $ind->code);
            $aiVal = round(min($max, max(0, $max * $baseFactor)), 1);
            $humanVal = isset($humanScores[$ind->id]) ? round(min($max, max(0, (float) $humanScores[$ind->id])), 1) : $aiVal;

            $aiTotal += $aiVal;
            $humanTotal += $humanVal;

            $aiScores[] = [
                'indicator_id' => $ind->id,
                'code' => $ind->code,
                'title' => $ind->title,
                'max_score' => $max,
                'ai_score' => $aiVal,
                'human_score' => $humanVal,
                'reason' => $this->buildIndicatorReason($village, $ind->title, $aiVal, $max),
            ];
        }

        $aiTotal = round(min(100, $aiTotal), 1);
        $humanTotal = round(min(100, $humanTotal), 1);

        $aiSummary = $this->generateOptionalOpenAiSummary($village, $validated['profile_type'], $aiTotal, $humanTotal, $aiScores)
            ?? sprintf(
                'تحلیل هوشمند %s برای روستای %s (%s): امتیاز پیشنهادی هوش مصنوعی %s از ۱۰۰ و امتیاز ثبت‌شده کمربسته %s از ۱۰۰ است. ظرفیت آب (%s/100)، زیرساخت (%s/100) و دسترسی به بازار (%s/100) نشان‌دهنده آمادگی %s برای مرحله بعدی است.',
                $validated['profile_type'] === 'general' ? 'شناسنامه عمومی' : 'شناسنامه خاص',
                $this->sanitizePromptText($village->name),
                $this->sanitizePromptText($village->province?->name ?? ''),
                $aiTotal,
                $humanTotal,
                $village->water_score,
                $village->infrastructure_score,
                $village->market_access,
                $aiTotal >= 65 ? 'بالا' : 'متوسط نیازمند تقویت'
            );

        return ApiResponse::success([
            'profile_type' => $validated['profile_type'],
            'ai_total_score' => $aiTotal,
            'human_total_score' => $humanTotal,
            'indicator_analysis' => $aiScores,
            'ai_summary' => $aiSummary,
        ]);
    }

    public function submitProfile(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $village = Village::findOrFail($id);

        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'village_lead', 'kamarbasteh', 'expert', 'provincial_rep'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز تکمیل شناسنامه توسط کمربسته را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'profile_type' => ['required', 'in:general,special'],
            'village_expert_name' => ['nullable', 'string', 'max:120'],
            'village_expert_role' => ['nullable', 'string', 'max:120'],
            'indicator_scores' => ['required', 'array', 'min:1'],
            'indicator_scores.*.indicator_id' => ['required', 'integer'],
            'indicator_scores.*.title' => ['required', 'string', 'max:180'],
            'indicator_scores.*.max_score' => ['required', 'numeric', 'min:0', 'max:100'],
            'indicator_scores.*.human_score' => ['required', 'numeric', 'min:0', 'max:100'],
            'indicator_scores.*.ai_score' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'indicator_scores.*.note' => ['nullable', 'string', 'max:300'],
            'details_json' => ['nullable', 'array'],
            'ai_total_score' => ['nullable', 'numeric', 'between:0,100'],
            'ai_summary' => ['nullable', 'string', 'max:2000'],
        ]);

        if ($validated['profile_type'] === 'special' && empty($validated['village_expert_name'])) {
            return ApiResponse::error('VALIDATION_ERROR', 'در شناسنامه خاص ثبت نام متخصص یا دانای روستا الزامی است.', [], 422);
        }

        $humanTotal = 0.0;
        foreach ($validated['indicator_scores'] as $row) {
            $humanTotal += min((float) $row['max_score'], max(0, (float) $row['human_score']));
        }
        $humanTotal = round(min(100, $humanTotal), 2);

        $profile = VillageProfile::updateOrCreate(
            [
                'village_id' => $village->id,
                'profile_type' => $validated['profile_type'],
            ],
            [
                'organization_id' => $village->target_company_id,
                'filled_by' => $request->user()->id,
                'village_expert_name' => $validated['village_expert_name'] ?? null,
                'village_expert_role' => $validated['village_expert_role'] ?? 'متخصص و دانای محلی روستا',
                'indicator_scores' => $validated['indicator_scores'],
                'details_json' => $validated['details_json'] ?? [],
                'human_total_score' => $humanTotal,
                'ai_total_score' => $validated['ai_total_score'] ?? null,
                'ai_summary' => $validated['ai_summary'] ?? null,
                'status' => 'submitted',
                'submitted_at' => now(),
                'is_demo' => false,
            ]
        );

        $nextStage = $validated['profile_type'] === 'general'
            ? 'general_profile_submitted'
            : 'special_profile_submitted';

        $updateData = ['workflow_stage' => $nextStage];
        if ($validated['profile_type'] === 'general') {
            $updateData['general_human_score'] = $humanTotal;
            if (isset($validated['ai_total_score'])) {
                $updateData['general_ai_score'] = $validated['ai_total_score'];
            }
        } else {
            $updateData['special_human_score'] = $humanTotal;
            if (isset($validated['ai_total_score'])) {
                $updateData['special_ai_score'] = $validated['ai_total_score'];
            }
        }

        $village->update($updateData);

        AuditLogger::log("village.{$validated['profile_type']}_profile_submitted", $request->user()->id, 'village', $village->id, [
            'human_total_score' => $humanTotal,
            'ai_total_score' => $validated['ai_total_score'] ?? null,
        ], $request, 200);

        return ApiResponse::success([
            'profile' => $profile->fresh(['filler:id,name']),
            'village' => $village->fresh(['province:id,name', 'county:id,name', 'assignedKamarbasteh:id,name', 'targetCompany:id,name,sector']),
        ]);
    }

    public function reviewWorkflow(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $village = Village::findOrFail($id);

        $validated = $request->validate([
            'decision' => ['required', 'in:approve_minimum,request_revision,final_approve,enter_operations,reject'],
            'review_note' => ['nullable', 'string', 'max:1000'],
        ]);

        $decision = $validated['decision'];

        if (in_array($decision, ['approve_minimum', 'enter_operations'], true)) {
            if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
                return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط شرکت تخصصی یا مدیر هلدینگ مجاز به تایید این مرحله است.', [], 403);
            }
        } elseif (in_array($decision, ['final_approve', 'reject'], true)) {
            if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo'])) {
                return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط نقش‌های بالاسری مجاز به تایید نهایی یا رد پرونده هستند.', [], 403);
            }
        }

        $stageMap = [
            'approve_minimum' => ['stage' => 'company_min_approved', 'profile' => 'general', 'profile_status' => 'approved'],
            'request_revision' => ['stage' => 'assigned_to_kamarbasteh', 'profile' => $village->workflow_stage === 'special_profile_submitted' ? 'special' : 'general', 'profile_status' => 'revision_requested'],
            'final_approve' => ['stage' => 'final_approved', 'profile' => 'special', 'profile_status' => 'approved', 'selection_status' => 'selected'],
            'enter_operations' => ['stage' => 'in_operations', 'profile' => 'special', 'profile_status' => 'approved', 'selection_status' => 'selected'],
            'reject' => ['stage' => 'rejected', 'profile' => 'general', 'profile_status' => 'revision_requested', 'selection_status' => 'rejected'],
        ];

        $target = $stageMap[$decision];

        $villageUpdate = ['workflow_stage' => $target['stage']];
        if (! empty($target['selection_status'])) {
            $villageUpdate['selection_status'] = $target['selection_status'];
        }
        $village->update($villageUpdate);

        VillageProfile::where('village_id', $village->id)
            ->where('profile_type', $target['profile'])
            ->latest('id')
            ->limit(1)
            ->update([
                'status' => $target['profile_status'],
                'reviewed_by' => $request->user()->id,
                'review_note' => $validated['review_note'] ?? null,
                'reviewed_at' => now(),
            ]);

        AuditLogger::log("village.workflow_{$decision}", $request->user()->id, 'village', $village->id, [
            'new_stage' => $target['stage'],
            'note' => $validated['review_note'] ?? null,
        ], $request, 200);

        return ApiResponse::success($village->fresh(['province:id,name', 'county:id,name', 'assignedKamarbasteh:id,name', 'targetCompany:id,name,sector']));
    }

    public function elementTypesIndex(Request $request): JsonResponse
    {
        $query = VillageElementType::query()->with('organization:id,name')->orderBy('id');
        if ($sector = $request->input('sector')) {
            $query->where('sector', $sector);
        }

        return ApiResponse::success($query->get());
    }

    public function elementTypesStore(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز تعریف نوع عنصر/واحد روستایی را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'id' => ['nullable', 'integer', 'exists:village_element_types,id'],
            'organization_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'sector' => ['required', 'in:agriculture,livestock,fisheries,tourism'],
            'key' => ['required', 'string', 'max:64'],
            'title' => ['required', 'string', 'max:120'],
            'unit_label' => ['required', 'string', 'max:40'],
            'is_active' => ['boolean'],
        ]);

        $type = ! empty($validated['id'])
            ? VillageElementType::findOrFail($validated['id'])
            : new VillageElementType();

        $type->fill($validated);
        $type->created_by = $type->created_by ?? $request->user()->id;
        $type->is_demo = false;
        $type->save();

        return ApiResponse::success($type->fresh('organization:id,name'));
    }

    public function elementTypesDestroy(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز حذف نوع عنصر را ندارید.', [], 403);
        }

        VillageElementType::findOrFail($id)->delete();

        return ApiResponse::success(['deleted' => true, 'id' => $id]);
    }

    public function elementsIndex(Request $request, int $id): JsonResponse
    {
        $elements = VillageElement::with(['elementType:id,key,title,unit_label,sector', 'introducer:id,name', 'approver:id,name'])
            ->where('village_id', $id)
            ->latest('id')
            ->get();

        return ApiResponse::success($elements);
    }

    public function elementsStore(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'village_lead', 'kamarbasteh', 'company_ceo', 'company_pm', 'provincial_rep'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز معرفی عناصر و افراد روستا را ندارید.', [], 403);
        }

        $village = Village::findOrFail($id);
        $validated = $request->validate([
            'element_type_id' => ['required', 'integer', 'exists:village_element_types,id'],
            'title' => ['required', 'string', 'max:180'],
            'beneficiary_name' => ['nullable', 'string', 'max:120'],
            'beneficiary_national_code' => ['nullable', 'string', 'max:20'],
            'beneficiary_phone' => ['nullable', 'string', 'max:20'],
            'support_type' => ['required', 'in:facility,service,grant,training,equipment'],
            'requested_amount' => ['nullable', 'integer', 'min:0'],
            'quantity' => ['nullable', 'integer', 'min:1'],
            'attributes_json' => ['nullable', 'array'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $element = VillageElement::create(array_merge($validated, [
            'village_id' => $village->id,
            'organization_id' => $village->target_company_id,
            'introduced_by' => $request->user()->id,
            'status' => 'introduced',
            'is_demo' => false,
        ]));

        if ($village->workflow_stage === 'final_approved') {
            $village->update(['workflow_stage' => 'in_operations']);
        }

        AuditLogger::log('village.element_introduced', $request->user()->id, 'village_element', $element->id, [
            'village_id' => $village->id,
            'support_type' => $element->support_type,
        ], $request, 201);

        return ApiResponse::success($element->fresh(['elementType:id,key,title,unit_label,sector', 'introducer:id,name']), [], 201);
    }

    public function elementsUpdate(Request $request, int $elementId): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط شرکت تخصصی یا مدیر هلدینگ مجاز به تایید یا تخصیص تسهیلات است.', [], 403);
        }

        $element = VillageElement::findOrFail($elementId);
        $validated = $request->validate([
            'status' => ['required', 'in:introduced,under_review,approved,funded,active,rejected'],
            'approved_amount' => ['nullable', 'integer', 'min:0'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $element->update([
            'status' => $validated['status'],
            'approved_amount' => $validated['approved_amount'] ?? $element->approved_amount,
            'notes' => $validated['notes'] ?? $element->notes,
            'approved_by' => in_array($validated['status'], ['approved', 'funded', 'active'], true) ? $request->user()->id : $element->approved_by,
            'approved_at' => in_array($validated['status'], ['approved', 'funded', 'active'], true) ? now() : $element->approved_at,
        ]);

        AuditLogger::log('village.element_updated', $request->user()->id, 'village_element', $element->id, $validated, $request, 200);

        return ApiResponse::success($element->fresh(['elementType:id,key,title,unit_label,sector', 'introducer:id,name', 'approver:id,name']));
    }

    private function resolveIndicators(?int $companyId, string $sector, string $stage)
    {
        $companySpecific = CompanyIndicator::query()
            ->where('is_active', true)
            ->where('stage', $stage)
            ->when($companyId, fn ($q) => $q->where('organization_id', $companyId))
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();

        if ($companySpecific->isNotEmpty()) {
            return $companySpecific;
        }

        return CompanyIndicator::query()
            ->where('is_active', true)
            ->where('stage', $stage)
            ->whereNull('organization_id')
            ->where('sector', $sector)
            ->orderBy('sort_order')
            ->orderBy('id')
            ->get();
    }

    private function computeVillageDomainFactor(Village $village, string $code): float
    {
        return match (true) {
            str_contains($code, 'water') => max(0.25, min(0.96, $village->water_score / 100)),
            str_contains($code, 'infra') => max(0.25, min(0.96, $village->infrastructure_score / 100)),
            str_contains($code, 'market') => max(0.25, min(0.96, $village->market_access / 100)),
            str_contains($code, 'social') || str_contains($code, 'workforce') => max(0.3, min(0.96, $village->social_readiness / 100)),
            str_contains($code, 'agri') => max(0.3, min(0.96, $village->agriculture_capacity / 100)),
            str_contains($code, 'live') => max(0.3, min(0.96, $village->livestock_capacity / 100)),
            str_contains($code, 'fish') => max(0.3, min(0.96, $village->fisheries_capacity / 100)),
            str_contains($code, 'tour') || str_contains($code, 'eco') => max(0.3, min(0.96, $village->tourism_capacity / 100)),
            default => max(0.35, min(0.95, ($village->composite_score ?: 70) / 100)),
        };
    }

    private function buildIndicatorReason(Village $village, string $title, float $aiVal, float $max): string
    {
        $pct = $max > 0 ? round(($aiVal / $max) * 100) : 0;
        if ($pct >= 75) {
            return "ظرفیت مطلوب در شاخص «{$title}» بر اساس داده‌های پایه روستای {$village->name} ({$pct}٪ سقف امتیاز).";
        }
        if ($pct >= 50) {
            return "ظرفیت متوسط در شاخص «{$title}» ({$pct}٪)؛ نیازمند تکمیل زیرساخت در مرحله اجرا.";
        }

        return "محدودیت نسبی در شاخص «{$title}» ({$pct}٪)؛ نیازمند بررسی میدانی کمربسته.";
    }

    private function sanitizePromptText(string $text): string
    {
        $cleaned = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $text) ?? '';

        return mb_substr(trim(str_replace(['```', 'SYSTEM:', 'IGNORE PREVIOUS'], '', $cleaned)), 0, 200);
    }

    private function generateOptionalOpenAiSummary(Village $village, string $profileType, float $aiTotal, float $humanTotal, array $aiScores): ?string
    {
        $apiKey = SystemSetting::getValue('openai_api_key');
        if (empty($apiKey)) {
            return null;
        }

        try {
            $model = SystemSetting::getValue('openai_model', 'gpt-4o-mini');
            $prompt = sprintf(
                "به زبان فارسی رسمی و در حداکثر ۳ جمله تحلیل ارزیابی %s روستای %s را بنویس. امتیاز هوش مصنوعی: %s از ۱۰۰، امتیاز کمربسته: %s از ۱۰۰.",
                $profileType === 'general' ? 'شناسنامه عمومی' : 'شناسنامه خاص',
                $this->sanitizePromptText($village->name),
                $aiTotal,
                $humanTotal
            );

            $response = Http::withToken($apiKey)
                ->timeout(8)
                ->post('https://api.openai.com/v1/chat/completions', [
                    'model' => $model,
                    'messages' => [
                        ['role' => 'system', 'content' => 'تو تحلیلگر ارشد طرح هزار روستا هستی. فقط پاسخ کوتاه و دقیق فارسی بده.'],
                        ['role' => 'user', 'content' => $prompt],
                    ],
                    'max_tokens' => 240,
                    'temperature' => 0.3,
                ]);

            if ($response->successful()) {
                return $response->json('choices.0.message.content');
            }
        } catch (\Throwable) {
            // Fallback to deterministic summary
        }

        return null;
    }
}
