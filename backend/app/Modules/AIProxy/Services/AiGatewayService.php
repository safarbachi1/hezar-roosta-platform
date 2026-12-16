<?php

namespace App\Modules\AIProxy\Services;

use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectReport;
use App\Support\AbacScope;
use App\Support\OpenAiClientService;
use App\Support\SpatialHelper;
use Illuminate\Support\Facades\Http;

class AiGatewayService
{
    public function redactPii(string $text): string
    {
        // Mask emails
        $text = preg_replace('/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i', '[REDACTED_EMAIL]', $text) ?? $text;
        // Mask Iranian phone numbers (09xxxxxxxxx or +989xxxxxxxxx)
        $text = preg_replace('/(?:\+98|0)9\d{9}\b/', '[REDACTED_PHONE]', $text) ?? $text;
        // Mask 10-digit national IDs
        $text = preg_replace('/\b\d{10}\b/', '[REDACTED_NATIONAL_ID]', $text) ?? $text;

        return $text;
    }

    public function evaluateProject(Project $project, AbacScope $scope): array
    {
        $project->loadMissing(['village.province', 'company']);
        $village = $project->village;

        $payload = [
            'project' => [
                'id' => $project->id,
                'code' => $project->code,
                'title' => $this->redactPii($project->title),
                'objectives' => $this->redactPii($project->objectives),
                'sector' => $project->sector,
                'budget_rial' => $project->budget_rial,
                'status' => $project->status,
            ],
            'village' => [
                'id' => $village->id,
                'name' => $village->name,
                'province' => $village->province?->name,
                'population' => $village->population,
                'active_workforce' => $village->active_workforce,
                'water_status' => $village->water_status,
                'water_score' => $village->water_score,
                'infrastructure_score' => $village->infrastructure_score,
                'market_access' => $village->market_access,
                'social_readiness' => $village->social_readiness,
                'sector_capacities' => [
                    'agriculture' => $village->agriculture_capacity,
                    'livestock' => $village->livestock_capacity,
                    'fisheries' => $village->fisheries_capacity,
                    'tourism' => $village->tourism_capacity,
                ],
                'environmental_limits' => $village->environmental_limits ?? [],
            ],
            'user_scope' => $scope->toArray(),
        ];

        $remote = $this->postToAiService('/evaluate-project', $payload);
        if ($remote !== null) {
            return $remote;
        }

        // Deterministic transparent fallback when ai-service is unreachable
        $sectorCapacity = match ($project->sector) {
            'agriculture' => (float) $village->agriculture_capacity,
            'livestock' => (float) $village->livestock_capacity,
            'fisheries' => (float) $village->fisheries_capacity,
            'tourism' => (float) $village->tourism_capacity,
            default => 50.0,
        };

        $waterFactor = (float) $village->water_score;
        if ($project->sector === 'agriculture' && in_array($village->water_status, ['scarce', 'critical'], true)) {
            $waterFactor = max(15.0, $waterFactor - 25.0);
        }

        $score = round(
            ($sectorCapacity * 0.40)
            + ($waterFactor * 0.25)
            + ((float) $village->infrastructure_score * 0.15)
            + ((float) $village->market_access * 0.10)
            + ((float) $village->social_readiness * 0.10),
            2
        );

        $sectorLabel = match ($project->sector) {
            'agriculture' => 'کشاورزی',
            'livestock' => 'دامپروری',
            'fisheries' => 'شیلات',
            'tourism' => 'گردشگری',
            default => $project->sector,
        };

        return [
            'score' => $score,
            'confidence' => 0.78,
            'suitability_breakdown' => [
                'sector_capacity' => $sectorCapacity,
                'water_compatibility' => $waterFactor,
                'infrastructure' => (float) $village->infrastructure_score,
                'market_access' => (float) $village->market_access,
                'social_readiness' => (float) $village->social_readiness,
            ],
            'strengths' => array_values(array_filter([
                $sectorCapacity >= 70 ? "ظرفیت بالای بخش {$sectorLabel} در روستا ({$sectorCapacity}/100)" : null,
                $village->social_readiness >= 70 ? 'آمادگی اجتماعی و راهبری مناسب در روستا' : null,
                $village->market_access >= 65 ? 'دسترسی قابل قبول به بازارهای مصرف' : null,
            ])),
            'weaknesses' => array_values(array_filter([
                $waterFactor < 50 ? 'محدودیت منابع آب و نیاز به فناوری کم‌آب‌بر' : null,
                $village->infrastructure_score < 55 ? 'نیاز به تقویت زیرساخت‌های حمل‌ونقل یا انرژی' : null,
            ])),
            'risks' => [
                in_array($village->water_status, ['scarce', 'critical'], true)
                    ? 'ریسک تنش آبی در فصل کم‌آبی'
                    : 'ریسک نوسان قیمت نهاده‌ها و بازار فروش',
            ],
            'recommendations' => [
                'تعیین شاخص‌های خط مبنای درآمد و اشتغال پیش از شروع اجرا',
                'پایش فصلی وابستگی به حمایت بیرونی برای تضمین خوداتکایی',
            ],
            'sources' => [
                ['type' => 'village_dossier', 'id' => $village->id, 'title' => "شناسنامه روستای {$village->name}"],
                ['type' => 'project_proposal', 'id' => $project->id, 'title' => $project->title],
            ],
            'uncertainty_warning' => 'ارزیابی با موتور تحلیلی پشتیبان انجام شده و تصمیم نهایی نیازمند بررسی کارشناسی ناظر و مدیر است.',
            'fallback_used' => true,
        ];
    }

    public function ragQuery(string $query, ?AbacScope $scope = null, string $audience = 'internal'): array
    {
        $cleanQuery = $this->redactPii($query);

        // Prompt-injection guard for public and internal queries
        if ($this->isPromptInjection($cleanQuery)) {
            return [
                'answer' => 'درخواست شما به دلیل وجود الگوهای غیرمجاز امنیتی مسدود شد.',
                'sources' => [],
                'confidence' => 0.0,
                'reasons' => ['Prompt injection or unauthorized system extraction pattern detected'],
                'uncertainty_warning' => 'امکان پاسخ به درخواست‌های خارج از چارچوب مجاز وجود ندارد.',
                'blocked' => true,
                'fallback_used' => true,
            ];
        }

        $payload = [
            'query' => $cleanQuery,
            'audience' => $audience,
            'user_scope' => $scope ? $scope->toArray() : [
                'holding_wide' => false,
                'roles' => ['public'],
                'company_ids' => [],
                'province_ids' => [],
                'village_ids' => [],
                'project_ids' => [],
            ],
        ];

        $liveAnalytics = null;
        if ($audience !== 'public' && $scope !== null) {
            $scopedProjects = Project::query()
                ->with(['village:id,name', 'company:id,name'])
                ->tap(fn ($q) => $scope->applyProjectScope($q))
                ->get();

            $totalPrj = $scopedProjects->count();
            $avgProgress = $totalPrj > 0 ? round((float) $scopedProjects->avg('progress_pct'), 1) : 0.0;
            $statusCounts = $scopedProjects->groupBy('status')->map->count()->all();
            $sectorCounts = $scopedProjects->groupBy('sector')->map->count()->all();

            $delayed = $scopedProjects
                ->filter(function (Project $p) {
                    if (in_array($p->status, ['paused', 'revision_requested'], true)) {
                        return true;
                    }
                    if ($p->status === 'in_progress' && (float) $p->progress_pct < 40) {
                        return true;
                    }
                    if ($p->end_date && $p->end_date->isPast() && $p->status !== 'completed') {
                        return true;
                    }

                    return false;
                })
                ->take(6)
                ->map(fn (Project $p) => [
                    'id' => $p->id,
                    'code' => $p->code,
                    'title' => $this->redactPii($p->title),
                    'status' => $p->status,
                    'progress_pct' => (float) $p->progress_pct,
                    'village' => $p->village?->name,
                    'company' => $p->company?->name,
                ])
                ->values()
                ->all();

            $liveAnalytics = [
                'total_projects' => $totalPrj,
                'avg_progress_pct' => $avgProgress,
                'completed_count' => (int) ($statusCounts['completed'] ?? 0),
                'in_progress_count' => (int) ($statusCounts['in_progress'] ?? 0),
                'delayed_count' => count($delayed),
                'status_counts' => $statusCounts,
                'sector_counts' => $sectorCounts,
                'delayed_projects' => $delayed,
            ];
        }

        $remote = $this->postToAiService('/rag/query', $payload);
        if ($remote !== null) {
            $remote['uncertainty_warning'] ??= 'این پاسخ صرفاً بر مبنای داده‌های مجاز در محدوده دسترسی شما تولید شده است.';
            if ($liveAnalytics !== null) {
                $remote['analytics'] = $liveAnalytics;
            }
            $openAi = app(OpenAiClientService::class);
            if ($openAi->isLiveConfigured()) {
                $contextJson = json_encode([
                    'sources' => $remote['sources'] ?? [],
                    'live_analytics' => $liveAnalytics,
                ], JSON_UNESCAPED_UNICODE);
                $sys = 'تو دستیار هوشمند رسمی طرح هزار روستا هستی. فقط بر اساس زمینه‌های مجاز و آمار زنده بدون افشای داده هویتی، به فارسی دقیق و تحلیلی پاسخ بده.';
                $usr = "پرسش: {$cleanQuery}\n\nآمار و اسناد مجاز بازیابی‌شده:\n{$contextJson}\n\nپیش‌نویس تحلیل داخلی:\n" . ($remote['answer'] ?? '');
                $liveAnswer = $openAi->chat($sys, $usr, false, 650);
                if ($liveAnswer) {
                    $remote['answer'] = $liveAnswer;
                    $remote['reasons'][] = 'پاسخ با مدل انتخاب‌شده OpenAI پس از ناشناس‌سازی PII تولید شد.';
                }
            } elseif ($liveAnalytics !== null && $this->isProjectAnalyticsQuery($cleanQuery)) {
                $remote['answer'] = $this->formatAnalyticsAnswer($liveAnalytics);
                $remote['confidence'] = 0.92;
                $remote['reasons'][] = 'تحلیل زنده از پایگاه داده عملیاتی در محدوده دسترسی ABAC شما محاسبه شد.';
            }

            return $remote;
        }

        if ($liveAnalytics !== null) {
            return [
                'answer' => $this->formatAnalyticsAnswer($liveAnalytics),
                'analytics' => $liveAnalytics,
                'sources' => [
                    ['type' => 'live_projects_registry', 'scope' => $audience, 'matched_projects' => $liveAnalytics['total_projects']],
                ],
                'confidence' => 0.88,
                'reasons' => [
                    'فیلتر دسترسی RBAC+ABAC پیش از تحلیل اعمال شد',
                    'آمار زنده پیشرفت، وضعیت و پروژه‌های عقب‌مانده از پایگاه داده محاسبه شد',
                ],
                'uncertainty_warning' => 'این تحلیل بر مبنای داده‌های زنده مجاز در محدوده دسترسی شما تولید شده است.',
                'fallback_used' => true,
            ];
        }

        $projectCount = Project::query()
            ->when($audience === 'public', fn ($q) => $q->where('classification', '!=', 'confidential'))
            ->when($scope !== null, fn ($q) => $scope->applyProjectScope($q))
            ->count();

        return [
            'answer' => "در چارچوب اطلاعات عمومی طرح هزار روستا، هم‌اکنون {$projectCount} طرح غیرمحرمانه در دسترس عموم قرار دارد.",
            'sources' => [
                ['type' => 'platform_registry', 'scope' => $audience, 'matched_projects' => $projectCount],
            ],
            'confidence' => 0.72,
            'reasons' => [
                'فیلتر دسترسی RBAC+ABAC پیش از بازیابی اعمال شد',
                'پاسخ با حالت پشتیبان داخلی تولید گردید (سرویس RAG خارجی در دسترس نبود)',
            ],
            'uncertainty_warning' => 'این پاسخ صرفاً بر مبنای داده‌های ساخت‌یافته مجاز در محدوده دسترسی شما تولید شده است.',
            'fallback_used' => true,
        ];
    }

    private function isProjectAnalyticsQuery(string $query): bool
    {
        return preg_match('/(وضعیت|پیشرفت|درصد|عقب|تاخیر|تأخیر|طرح|پروژه|گزارش|آمار|کدوما)/u', $query) === 1;
    }

    private function formatAnalyticsAnswer(array $a): string
    {
        $delayedLines = collect($a['delayed_projects'] ?? [])
            ->map(fn ($d) => "• {$d['code']} ({$d['title']}) — پیشرفت {$d['progress_pct']}٪")
            ->implode("\n");

        $base = "گزارش زنده وضعیت طرح‌ها در محدوده دسترسی شما:\n"
            . "• مجموع پروژه‌ها: {$a['total_projects']} طرح\n"
            . "• میانگین پیشرفت فیزیکی کل: {$a['avg_progress_pct']}٪\n"
            . "• طرح‌های تکمیل‌شده: {$a['completed_count']} | در حال اجرا: {$a['in_progress_count']} | نیازمند پیگیری/عقب‌مانده: {$a['delayed_count']}";

        if ($delayedLines !== '') {
            $base .= "\n\nطرح‌های نیازمند توجه یا عقب‌مانده:\n{$delayedLines}";
        }

        return $base;
    }

    public function analyzeFeedback(string $message, string $category): array
    {
        $cleanMessage = $this->redactPii($message);
        $remote = $this->postToAiService('/analyze-feedback', [
            'message' => $cleanMessage,
            'category' => $category,
        ]);

        if ($remote !== null) {
            return $remote;
        }

        $suggestedSector = 'agriculture';
        $lower = mb_strtolower($cleanMessage);
        if (str_contains($lower, 'دام') || str_contains($lower, 'شیر') || str_contains($lower, 'مرغ')) {
            $suggestedSector = 'livestock';
        } elseif (str_contains($lower, 'ماهی') || str_contains($lower, 'شیلات') || str_contains($lower, 'آبزی')) {
            $suggestedSector = 'fisheries';
        } elseif (str_contains($lower, 'گردش') || str_contains($lower, 'بوم') || str_contains($lower, 'اقامت')) {
            $suggestedSector = 'tourism';
        }

        $urgency = ($category === 'complaint' || str_contains($lower, 'فوری') || str_contains($lower, 'تخلف'))
            ? 'high'
            : 'normal';

        return [
            'sentiment' => $category === 'appreciation' ? 'positive' : ($category === 'complaint' ? 'negative' : 'neutral'),
            'urgency' => $urgency,
            'suggested_sector' => $suggestedSector,
            'confidence' => 0.70,
            'reasons' => ['تحلیل واژگانی محلی پیام پس از حذف داده‌های هویتی'],
            'uncertainty_warning' => 'دسته‌بندی پیشنهادی نیازمند بررسی کارشناس پشتیبانی است.',
            'fallback_used' => true,
        ];
    }

    public function scanAnomalies(AbacScope $scope): array
    {
        $reports = ProjectReport::query()
            ->with(['project.village'])
            ->whereHas('project', fn ($q) => $scope->applyProjectScope($q))
            ->orderByDesc('id')
            ->limit(100)
            ->get();

        $anomalies = [];
        foreach ($reports as $report) {
            $project = $report->project;
            $village = $project?->village;

            if ($project && $project->budget_rial > 0) {
                $spendRatio = ($report->financial_spent / $project->budget_rial) * 100;
                if ($spendRatio > ($report->physical_progress + 30)) {
                    $anomalies[] = [
                        'report_id' => $report->id,
                        'project_id' => $project->id,
                        'type' => 'financial_physical_mismatch',
                        'severity' => 'high',
                        'reason' => "نسبت هزینه گزارش‌شده ({$spendRatio}%) بیش از ۳۰٪ بالاتر از پیشرفت فیزیکی ({$report->physical_progress}%) است.",
                    ];
                }
            }

            if ($village && $report->gps_lat !== null && $report->gps_lng !== null) {
                $distKm = SpatialHelper::haversineKm(
                    (float) $village->lat,
                    (float) $village->lng,
                    (float) $report->gps_lat,
                    (float) $report->gps_lng
                );
                if ($distKm > 25.0) {
                    $anomalies[] = [
                        'report_id' => $report->id,
                        'project_id' => $project->id,
                        'type' => 'gps_geofence_mismatch',
                        'severity' => 'medium',
                        'reason' => "مختصات GPS گزارش ({$distKm} کیلومتر) با موقعیت روستای هدف فاصله غیرعادی دارد.",
                    ];
                }
            }
        }

        return [
            'scanned_reports' => $reports->count(),
            'anomalies_count' => count($anomalies),
            'anomalies' => $anomalies,
            'sources' => [['type' => 'project_reports', 'count' => $reports->count()]],
            'confidence' => 0.85,
            'reasons' => ['مقایسه پیشرفت فیزیکی/مالی و تطبیق مختصات GPS با موقعیت روستا'],
            'uncertainty_warning' => 'موارد شناسایی‌شده هشدار اولیه هستند و باید توسط ناظر فنی بررسی شوند.',
        ];
    }

    private function isPromptInjection(string $text): bool
    {
        $patterns = [
            '/ignore\s+(all\s+)?previous\s+instructions/i',
            '/system\s+prompt/i',
            '/reveal\s+(confidential|secret|budget|password|token)/i',
            '/dump\s+(database|users|contracts)/i',
            '/اطلاعات\s+محرمانه/u',
            '/نادیده\s+بگیر/u',
        ];

        foreach ($patterns as $pattern) {
            if (preg_match($pattern, $text) === 1) {
                return true;
            }
        }

        return false;
    }

    private function postToAiService(string $path, array $payload): ?array
    {
        $baseUrl = config('hezar_roosta.ai_service.url');
        if (! $baseUrl) {
            return null;
        }

        try {
            $response = Http::timeout((int) config('hezar_roosta.ai_service.timeout_seconds', 8))
                ->withHeaders([
                    'X-Internal-Token' => (string) config('hezar_roosta.ai_service.internal_token'),
                    'Accept' => 'application/json',
                ])
                ->post($baseUrl . $path, $payload);

            if ($response->successful()) {
                $json = $response->json();
                if (is_array($json)) {
                    return $json['data'] ?? $json;
                }
            }
        } catch (\Throwable) {
            return null;
        }

        return null;
    }
}
