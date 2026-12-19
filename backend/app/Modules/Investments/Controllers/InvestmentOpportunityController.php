<?php

namespace App\Modules\Investments\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\IAM\Models\SystemSetting;
use App\Modules\Investments\Models\InvestmentInquiry;
use App\Modules\Investments\Models\InvestmentOpportunity;
use App\Modules\Villages\Models\Village;
use App\Support\AbacScope;
use App\Support\ApiResponse;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

class InvestmentOpportunityController extends Controller
{
    // ==================== PUBLIC PORTAL (STRICT ALLOWLIST) ====================

    public function publicIndex(Request $request): JsonResponse
    {
        $query = InvestmentOpportunity::query()
            ->with(['village:id,name,province_id,county_id,lat,lng,primary_sector,composite_score', 'village.province:id,name', 'village.county:id,name', 'organization:id,name,sector'])
            ->where('status', 'published');

        if ($sector = $request->input('sector')) {
            $query->where('sector', $sector);
        }
        if ($provinceId = $request->input('province_id')) {
            $query->whereHas('village', fn ($q) => $q->where('province_id', (int) $provinceId));
        }
        if ($q = $request->input('q')) {
            $query->where(function ($sub) use ($q) {
                $sub->where('title', 'like', "%{$q}%")
                    ->orWhere('summary', 'like', "%{$q}%")
                    ->orWhereHas('village', fn ($v) => $v->where('name', 'like', "%{$q}%"));
            });
        }
        if ($request->input('sort') === 'roi') {
            $query->orderByDesc('expected_roi_pct');
        } elseif ($request->input('sort') === 'capital_asc') {
            $query->orderBy('required_capital');
        } else {
            $query->orderByDesc('is_featured')->orderByDesc('published_at')->orderByDesc('id');
        }

        $items = $query->limit(24)->get()->map(fn (InvestmentOpportunity $o) => $this->transformPublic($o));

        return ApiResponse::success($items, [
            'total' => $items->count(),
            'currency' => 'toman',
        ]);
    }

    public function publicShow(int $id): JsonResponse
    {
        $opp = InvestmentOpportunity::query()
            ->with(['village:id,name,province_id,county_id,lat,lng,primary_sector,composite_score,population,active_workforce', 'village.province:id,name', 'village.county:id,name', 'organization:id,name,sector'])
            ->where('status', 'published')
            ->findOrFail($id);

        return ApiResponse::success($this->transformPublic($opp));
    }

    public function submitPublicInquiry(Request $request, int $id): JsonResponse
    {
        $opp = InvestmentOpportunity::query()->where('status', 'published')->findOrFail($id);

        $validated = $request->validate([
            'full_name' => ['required', 'string', 'max:120'],
            'phone' => ['required', 'string', 'min:10', 'max:20'],
            'email' => ['nullable', 'email', 'max:160'],
            'company_or_org' => ['nullable', 'string', 'max:160'],
            'estimated_budget' => ['nullable', 'integer', 'min:0'],
            'inquiry_type' => ['required', 'in:register_interest,question,meeting_request'],
            'question_text' => ['nullable', 'string', 'max:1500'],
        ]);

        $trackingCode = 'INVQ-1405-' . strtoupper(Str::random(5));

        $inquiry = InvestmentInquiry::create(array_merge($validated, [
            'opportunity_id' => $opp->id,
            'user_id' => $request->user()?->id,
            'tracking_code' => $trackingCode,
            'estimated_budget' => (int) ($validated['estimated_budget'] ?? 0),
            'status' => 'new',
            'is_demo' => false,
        ]));

        AuditLogger::log('investment.inquiry_submitted', $request->user()?->id, 'investment_inquiry', $inquiry->id, [
            'opportunity_id' => $opp->id,
            'inquiry_type' => $inquiry->inquiry_type,
        ], $request, 201);

        return ApiResponse::success([
            'tracking_code' => $inquiry->tracking_code,
            'status' => $inquiry->status,
            'opportunity_title' => $opp->title,
            'message' => 'درخواست شما با موفقیت ثبت شد. کارشناسان طرح از طریق شماره تماس درج‌شده با شما ارتباط می‌گیرند.',
        ], [], 201);
    }

    public function trackPublicInquiry(string $trackingCode): JsonResponse
    {
        $inquiry = InvestmentInquiry::query()
            ->with('opportunity:id,code,title,sector')
            ->where('tracking_code', $trackingCode)
            ->firstOrFail();

        return ApiResponse::success([
            'tracking_code' => $inquiry->tracking_code,
            'opportunity_title' => $inquiry->opportunity?->title,
            'inquiry_type' => $inquiry->inquiry_type,
            'status' => $inquiry->status,
            'admin_response' => $inquiry->admin_response,
            'created_at' => $inquiry->created_at?->toIso8601String(),
            'responded_at' => $inquiry->responded_at?->toIso8601String(),
        ]);
    }

    // ==================== ADMIN / COMPANY PANEL ====================

    public function index(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        $query = InvestmentOpportunity::query()
            ->with(['village:id,name,province_id,county_id,lat,lng,composite_score', 'village.province:id,name', 'organization:id,name,sector'])
            ->withCount(['inquiries', 'inquiries as new_inquiries_count' => fn ($q) => $q->where('status', 'new')]);

        if (! $scope->isHoldingWide() && ! empty($scope->organizationIds)) {
            $query->whereIn('organization_id', $scope->organizationIds);
        }
        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }
        if ($sector = $request->input('sector')) {
            $query->where('sector', $sector);
        }

        $items = $query->orderByDesc('id')->get();

        $summary = [
            'total_opportunities' => $items->count(),
            'published_count' => $items->where('status', 'published')->count(),
            'pending_review_count' => $items->where('status', 'pending_review')->count(),
            'total_required_capital' => (int) $items->sum('required_capital'),
            'total_raised_capital' => (int) $items->sum('raised_capital'),
            'total_inquiries' => (int) $items->sum('inquiries_count'),
            'new_inquiries' => (int) $items->sum('new_inquiries_count'),
        ];

        return ApiResponse::success($items, ['summary' => $summary, 'currency' => 'toman']);
    }

    public function store(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ثبت فرصت سرمایه‌گذاری را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'village_id' => ['required', 'integer', 'exists:villages,id'],
            'organization_id' => ['nullable', 'integer', 'exists:organizations,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'title' => ['required', 'string', 'max:200'],
            'sector' => ['required', 'in:agriculture,livestock,fisheries,tourism'],
            'summary' => ['required', 'string', 'max:1000'],
            'description' => ['nullable', 'string', 'max:4000'],
            'required_capital' => ['required', 'integer', 'min:0'],
            'min_investment' => ['nullable', 'integer', 'min:0'],
            'raised_capital' => ['nullable', 'integer', 'min:0'],
            'expected_roi_pct' => ['nullable', 'numeric', 'between:0,500'],
            'payback_months' => ['nullable', 'integer', 'min:1', 'max:240'],
            'risk_level' => ['nullable', 'in:low,medium,high'],
            'cover_image_url' => ['nullable', 'string', 'max:400'],
            'is_featured' => ['boolean'],
        ]);

        $opp = InvestmentOpportunity::create(array_merge($validated, [
            'code' => 'INV-1405-' . strtoupper(Str::random(4)),
            'min_investment' => (int) ($validated['min_investment'] ?? round($validated['required_capital'] * 0.05)),
            'raised_capital' => (int) ($validated['raised_capital'] ?? 0),
            'risk_level' => $validated['risk_level'] ?? 'medium',
            'cover_image_url' => $validated['cover_image_url'] ?: '/intro/village-real.jpg',
            'status' => 'pending_review',
            'created_by' => $request->user()->id,
            'is_demo' => false,
        ]));

        AuditLogger::log('investment.created', $request->user()->id, 'investment_opportunity', $opp->id, ['code' => $opp->code], $request, 201);

        return ApiResponse::success($opp->fresh(['village:id,name,province_id', 'village.province:id,name', 'organization:id,name']), [], 201);
    }

    public function update(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز ویرایش فرصت سرمایه‌گذاری را ندارید.', [], 403);
        }

        $opp = InvestmentOpportunity::findOrFail($id);
        $validated = $request->validate([
            'title' => ['sometimes', 'string', 'max:200'],
            'sector' => ['sometimes', 'in:agriculture,livestock,fisheries,tourism'],
            'summary' => ['sometimes', 'string', 'max:1000'],
            'description' => ['nullable', 'string', 'max:4000'],
            'required_capital' => ['sometimes', 'integer', 'min:0'],
            'min_investment' => ['nullable', 'integer', 'min:0'],
            'raised_capital' => ['nullable', 'integer', 'min:0'],
            'expected_roi_pct' => ['nullable', 'numeric', 'between:0,500'],
            'payback_months' => ['nullable', 'integer', 'min:1', 'max:240'],
            'risk_level' => ['nullable', 'in:low,medium,high'],
            'cover_image_url' => ['nullable', 'string', 'max:400'],
            'is_featured' => ['boolean'],
        ]);

        $opp->update($validated);
        AuditLogger::log('investment.updated', $request->user()->id, 'investment_opportunity', $opp->id, [], $request, 200);

        return ApiResponse::success($opp->fresh(['village:id,name,province_id', 'village.province:id,name', 'organization:id,name']));
    }

    public function updateStatus(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط مدیران هلدینگ یا مدیرعامل شرکت مجاز به انتشار یا تغییر وضعیت فرصت هستند.', [], 403);
        }

        $opp = InvestmentOpportunity::findOrFail($id);
        $validated = $request->validate([
            'status' => ['required', 'in:draft,pending_review,published,funded,closed'],
            'is_featured' => ['sometimes', 'boolean'],
        ]);

        $updates = ['status' => $validated['status']];
        if (array_key_exists('is_featured', $validated)) {
            $updates['is_featured'] = $validated['is_featured'];
        }
        if ($validated['status'] === 'published') {
            $updates['published_at'] = $opp->published_at ?? now();
            $updates['approved_by'] = $request->user()->id;
        }

        $opp->update($updates);
        AuditLogger::log('investment.status_changed', $request->user()->id, 'investment_opportunity', $opp->id, $updates, $request, 200);

        return ApiResponse::success($opp->fresh(['village:id,name,province_id', 'village.province:id,name', 'organization:id,name']));
    }

    public function destroy(Request $request, int $id): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'فقط مدیر کل سامانه مجاز به حذف فرصت سرمایه‌گذاری است.', [], 403);
        }

        InvestmentOpportunity::findOrFail($id)->delete();

        return ApiResponse::success(['deleted' => true, 'id' => $id]);
    }

    public function aiGenerate(Request $request): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز تولید هوشمند فرصت سرمایه‌گذاری را ندارید.', [], 403);
        }

        $validated = $request->validate([
            'village_id' => ['required', 'integer', 'exists:villages,id'],
            'sector' => ['nullable', 'in:agriculture,livestock,fisheries,tourism'],
        ]);

        $village = Village::with(['province:id,name', 'county:id,name', 'targetCompany:id,name,sector'])->findOrFail($validated['village_id']);
        $sector = $validated['sector'] ?? $village->primary_sector;

        $draft = $this->buildAiDraft($village, $sector);

        // Always saved as pending_review (human approval required before public publishing!)
        $opp = InvestmentOpportunity::create([
            'village_id' => $village->id,
            'organization_id' => $village->target_company_id,
            'code' => 'INV-AI-' . strtoupper(Str::random(4)),
            'title' => $draft['title'],
            'sector' => $sector,
            'summary' => $draft['summary'],
            'description' => $draft['description'],
            'required_capital' => $draft['required_capital'],
            'min_investment' => $draft['min_investment'],
            'raised_capital' => 0,
            'expected_roi_pct' => $draft['expected_roi_pct'],
            'payback_months' => $draft['payback_months'],
            'risk_level' => $draft['risk_level'],
            'ai_generated' => true,
            'ai_confidence_score' => $draft['ai_confidence_score'],
            'ai_analysis_json' => $draft['ai_analysis_json'],
            'cover_image_url' => $draft['cover_image_url'],
            'status' => 'pending_review',
            'is_featured' => false,
            'created_by' => $request->user()->id,
            'is_demo' => false,
        ]);

        AuditLogger::log('investment.ai_generated', $request->user()->id, 'investment_opportunity', $opp->id, [
            'village_id' => $village->id,
            'sector' => $sector,
        ], $request, 201);

        return ApiResponse::success($opp->fresh(['village:id,name,province_id', 'village.province:id,name', 'organization:id,name']), [], 201);
    }

    public function inquiriesIndex(Request $request, ?int $id = null): JsonResponse
    {
        $query = InvestmentInquiry::query()
            ->with(['opportunity:id,code,title,sector,village_id', 'opportunity.village:id,name', 'assignee:id,name'])
            ->latest('id');

        if ($id) {
            $query->where('opportunity_id', $id);
        }
        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        return ApiResponse::success($query->get());
    }

    public function updateInquiry(Request $request, int $inquiryId): JsonResponse
    {
        $scope = AbacScope::forUser($request->user());
        if (! $scope->hasRole(['holding_admin', 'holding_exec', 'company_ceo', 'company_pm', 'support_agent'])) {
            return ApiResponse::error('FORBIDDEN_SCOPE', 'مجوز مدیریت درخواست سرمایه‌گذاری را ندارید.', [], 403);
        }

        $inquiry = InvestmentInquiry::findOrFail($inquiryId);
        $validated = $request->validate([
            'status' => ['required', 'in:new,contacted,negotiating,approved,closed'],
            'admin_response' => ['nullable', 'string', 'max:2000'],
            'internal_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $inquiry->update([
            'status' => $validated['status'],
            'admin_response' => $validated['admin_response'] ?? $inquiry->admin_response,
            'internal_notes' => $validated['internal_notes'] ?? $inquiry->internal_notes,
            'assigned_to' => $inquiry->assigned_to ?? $request->user()->id,
            'responded_at' => ! empty($validated['admin_response']) ? now() : $inquiry->responded_at,
        ]);

        AuditLogger::log('investment.inquiry_updated', $request->user()->id, 'investment_inquiry', $inquiry->id, ['status' => $validated['status']], $request, 200);

        return ApiResponse::success($inquiry->fresh(['opportunity:id,code,title', 'assignee:id,name']));
    }

    public function exportInquiriesCsv(Request $request): StreamedResponse
    {
        $rows = InvestmentInquiry::query()
            ->with(['opportunity:id,code,title'])
            ->latest('id')
            ->get();

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['کد رهگیری', 'طرح', 'نام متقاضی', 'موبایل', 'ایمیل', 'نوع درخواست', 'مبلغ پیشنهادی (تومان)', 'وضعیت', 'سوال/پیام', 'پاسخ کارشناس']);
            foreach ($rows as $r) {
                fputcsv($out, [
                    $r->tracking_code,
                    $r->opportunity?->title,
                    $r->full_name,
                    $r->phone,
                    $r->email,
                    $r->inquiry_type,
                    $r->estimated_budget,
                    $r->status,
                    $r->question_text,
                    $r->admin_response,
                ]);
            }
            fclose($out);
        }, 'investment-inquiries.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    // ==================== HELPERS ====================

    private function transformPublic(InvestmentOpportunity $o): array
    {
        $progress = $o->required_capital > 0
            ? round(min(100, ($o->raised_capital / $o->required_capital) * 100), 1)
            : 0;

        return [
            'id' => $o->id,
            'code' => $o->code,
            'title' => $o->title,
            'sector' => $o->sector,
            'summary' => $o->summary,
            'description' => $o->description,
            'required_capital' => $o->required_capital,
            'min_investment' => $o->min_investment,
            'raised_capital' => $o->raised_capital,
            'funding_progress_pct' => $progress,
            'expected_roi_pct' => $o->expected_roi_pct,
            'payback_months' => $o->payback_months,
            'risk_level' => $o->risk_level,
            'ai_generated' => $o->ai_generated,
            'ai_confidence_score' => $o->ai_confidence_score,
            'ai_analysis_json' => $o->ai_analysis_json,
            'cover_image_url' => $o->cover_image_url ?: '/intro/village-real.jpg',
            'gallery_json' => $o->gallery_json,
            'is_featured' => $o->is_featured,
            'company_name' => $o->organization?->name,
            'village_id' => $o->village_id,
            'village_name' => $o->village?->name,
            'province_id' => $o->village?->province_id,
            'province_name' => $o->village?->province?->name,
            'county_name' => $o->village?->county?->name,
            'lat' => $o->village?->lat,
            'lng' => $o->village?->lng,
            'published_at' => $o->published_at?->toIso8601String(),
            'is_demo' => $o->is_demo,
        ];
    }

    private function buildAiDraft(Village $village, string $sector): array
    {
        $sectorTitles = [
            'agriculture' => "توسعه کشت گلخانه‌ای و فرآوری محصولات کشاورزی روستای {$village->name}",
            'livestock' => "راه‌اندازی واحد دامداری مدرن و لبنیات محلی روستای {$village->name}",
            'fisheries' => "احداث مزرعه پرورش آبزیان و زنجیره سرد روستای {$village->name}",
            'tourism' => "توسعه اقامتگاه‌های بوم‌گردی و گردشگری روستای {$village->name}",
        ];
        $sectorCaps = [
            'agriculture' => ['cap' => 3800000000, 'roi' => 32.0, 'months' => 24, 'img' => '/intro/village-real.jpg'],
            'livestock' => ['cap' => 3200000000, 'roi' => 28.5, 'months' => 27, 'img' => '/intro/village-real.jpg'],
            'fisheries' => ['cap' => 4600000000, 'roi' => 36.0, 'months' => 25, 'img' => '/intro/iran-satellite.jpg'],
            'tourism' => ['cap' => 2400000000, 'roi' => 30.0, 'months' => 26, 'img' => '/intro/tehran-alborz.jpg'],
        ];
        $cfg = $sectorCaps[$sector] ?? $sectorCaps['agriculture'];
        $confidence = round(min(94, max(68, ($village->composite_score ?: 75) + 4)), 1);
        $risk = $confidence >= 82 ? 'low' : ($confidence >= 72 ? 'medium' : 'high');

        $safeName = mb_substr(preg_replace('/[\x00-\x1F\x7F]/u', ' ', $village->name) ?? '', 0, 80);
        $summary = "فرصت سرمایه‌گذاری پیشنهادی هوش مصنوعی برای روستای {$safeName} در حوزه تخصصی با تکیه بر امتیاز ترکیبی {$village->composite_score}، وضعیت منابع آب ({$village->water_score}/100) و دسترسی به بازار ({$village->market_access}/100).";
        $description = $summary;

        $apiKey = SystemSetting::getValue('openai_api_key');
        if (! empty($apiKey)) {
            try {
                $model = SystemSetting::getValue('openai_model', 'gpt-4o-mini');
                $res = Http::withToken($apiKey)
                    ->timeout(8)
                    ->post('https://api.openai.com/v1/chat/completions', [
                        'model' => $model,
                        'messages' => [
                            ['role' => 'system', 'content' => 'تو تحلیلگر فرصت‌های سرمایه‌گذاری طرح هزار روستا هستی. فقط یک توضیح اجرایی حرفه‌ای و کوتاه (حداکثر ۴ جمله) به زبان فارسی تولید کن.'],
                            ['role' => 'user', 'content' => "توضیح فرصت سرمایه‌گذاری برای روستای {$safeName} در حوزه {$sector} با امتیاز آب {$village->water_score} و زیرساخت {$village->infrastructure_score} بنویس."],
                        ],
                        'max_tokens' => 250,
                        'temperature' => 0.3,
                    ]);
                if ($res->successful() && $res->json('choices.0.message.content')) {
                    $description = $res->json('choices.0.message.content');
                }
            } catch (\Throwable) {
                // fallback to deterministic draft
            }
        }

        return [
            'title' => $sectorTitles[$sector] ?? $sectorTitles['agriculture'],
            'summary' => $summary,
            'description' => $description,
            'required_capital' => $cfg['cap'],
            'min_investment' => (int) round($cfg['cap'] * 0.05),
            'expected_roi_pct' => $cfg['roi'],
            'payback_months' => $cfg['months'],
            'risk_level' => $risk,
            'ai_confidence_score' => $confidence,
            'cover_image_url' => $cfg['img'],
            'ai_analysis_json' => [
                'strengths' => [
                    "امتیاز ترکیبی مطلوب روستای {$safeName} ({$village->composite_score}/100)",
                    "آمادگی اجتماعی ({$village->social_readiness}/100) و نیروی کار فعال محلی",
                    "پتانسیل دسترسی به بازار منطقه‌ای ({$village->market_access}/100)",
                ],
                'risks' => [
                    'نیاز به تکمیل بررسی نهایی و قرارداد مشارکتی قبل از جذب کامل سرمایه',
                    'مدیریت ریسک‌های فصلی و نوسان قیمت نهاده‌ها',
                ],
                'data_sources' => [
                    'شناسنامه عمومی و خاص روستا',
                    'تحلیل هوشمند ظرفیت‌های مکانی و اقتصادی',
                ],
                'recommendation' => 'در انتظار بررسی و تأیید مدیر پیش از انتشار عمومی در سایت',
            ],
        ];
    }
}
