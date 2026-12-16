<?php

namespace App\Modules\PublicPortal\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\AIProxy\Services\AiGatewayService;
use App\Modules\IAM\Models\Organization;
use App\Modules\IAM\Models\Province;
use App\Modules\Projects\Models\Project;
use App\Modules\PublicPortal\Models\PublicFeedback;
use App\Modules\PublicPortal\Transformers\PublicAllowlistTransformer;
use App\Modules\Villages\Models\Village;
use App\Support\ApiResponse;
use App\Support\OpenAiClientService;
use App\Support\SmsGatewayService;
use App\Support\SpatialHelper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class PublicPortalController extends Controller
{
    public function __construct(private readonly AiGatewayService $aiGateway)
    {
    }

    public function overview(): JsonResponse
    {
        $publicProjects = Project::where('classification', '!=', 'confidential');
        $publicVillages = Village::where('classification', '!=', 'confidential');

        return ApiResponse::success([
            'total_villages' => (clone $publicVillages)->count(),
            'selected_villages' => (clone $publicVillages)->where('selection_status', 'selected')->count(),
            'total_public_projects' => (clone $publicProjects)->count(),
            'completed_projects' => (clone $publicProjects)->where('status', 'completed')->count(),
            'in_progress_projects' => (clone $publicProjects)->where('status', 'in_progress')->count(),
            'provinces_covered' => (clone $publicVillages)->distinct('province_id')->count('province_id'),
            'sectors_summary' => (clone $publicProjects)->selectRaw('sector, count(*) as count')->groupBy('sector')->pluck('count', 'sector'),
            'demo_notice' => 'داده‌های نمونه با برچسب آزمایشی (Demo) نمایش داده می‌شوند.',
            'is_demo' => true,
        ]);
    }

    public function map(): JsonResponse
    {
        $villages = Village::query()
            ->with('province:id,name')
            ->where('classification', '!=', 'confidential')
            ->get();

        $projects = Project::query()
            ->with(['village.province', 'company:id,name'])
            ->where('classification', '!=', 'confidential')
            ->get();

        $projectsByVillage = $projects->groupBy('village_id');

        $features = [];
        foreach ($villages as $village) {
            $props = PublicAllowlistTransformer::village($village);
            $props['layer'] = 'village';
            $villageProjects = $projectsByVillage->get($village->id, collect());
            $props['involved_companies'] = $villageProjects
                ->map(fn (Project $p) => $p->company?->name)
                ->filter()
                ->unique()
                ->values()
                ->all();
            $props['projects_count'] = $villageProjects->count();
            $features[] = SpatialHelper::toPointFeature((float) $village->lat, (float) $village->lng, $props, 'village-' . $village->id);
        }

        foreach ($projects as $project) {
            if (! $project->village) {
                continue;
            }
            $props = PublicAllowlistTransformer::project($project);
            $props['layer'] = 'project';
            $features[] = SpatialHelper::toPointFeature(
                (float) $project->village->lat,
                (float) $project->village->lng,
                $props,
                'project-' . $project->id
            );
        }

        $zoneStats = [];
        foreach ($villages as $v) {
            $pid = $v->province_id;
            $zoneStats[$pid] ??= ['villages_count' => 0, 'projects_count' => 0, '_progress_sum' => 0];
            $zoneStats[$pid]['villages_count']++;
        }
        foreach ($projects as $p) {
            $pid = $p->village?->province_id;
            if (! $pid) {
                continue;
            }
            $zoneStats[$pid] ??= ['villages_count' => 0, 'projects_count' => 0, '_progress_sum' => 0];
            $zoneStats[$pid]['projects_count']++;
            $zoneStats[$pid]['_progress_sum'] += (float) $p->progress_pct;
        }
        foreach ($zoneStats as &$st) {
            $st['avg_progress_pct'] = $st['projects_count'] > 0 ? round($st['_progress_sum'] / $st['projects_count'], 1) : 0;
            unset($st['_progress_sum']);
        }
        $zoneFeatures = SpatialHelper::buildProvinceZoneFeatures(Province::all(), $zoneStats);

        return ApiResponse::success(SpatialHelper::toFeatureCollection($features, ['zones' => $zoneFeatures]));
    }

    public function geoHierarchy(): JsonResponse
    {
        $provinces = Province::query()
            ->with(['counties:id,province_id,name,code'])
            ->orderBy('name')
            ->get(['id', 'name', 'code', 'center_lat', 'center_lng']);

        $villages = Village::query()
            ->where('classification', '!=', 'confidential')
            ->orderBy('name')
            ->get(['id', 'province_id', 'county_id', 'name', 'code', 'lat', 'lng', 'primary_sector', 'composite_score']);

        return ApiResponse::success([
            'provinces' => $provinces,
            'villages' => $villages,
        ]);
    }

    public function villages(Request $request): JsonResponse
    {
        $query = Village::query()
            ->with(['province:id,name', 'county:id,name', 'targetCompany:id,name'])
            ->withCount(['elements' => fn ($q) => $q->whereIn('status', ['approved', 'funded', 'active'])])
            ->where('classification', '!=', 'confidential');

        if ($provinceId = $request->input('province_id')) {
            $query->where('province_id', (int) $provinceId);
        }
        if ($sector = $request->input('sector')) {
            $query->where('primary_sector', $sector);
        }

        $villages = $query->orderByDesc('composite_score')->paginate((int) $request->input('per_page', 20));
        $items = collect($villages->items())->map(fn (Village $v) => PublicAllowlistTransformer::village($v));

        return ApiResponse::success($items, [
            'page' => $villages->currentPage(),
            'total' => $villages->total(),
        ]);
    }

    public function showVillage(int $id): JsonResponse
    {
        $village = Village::with(['province:id,name', 'county:id,name', 'targetCompany:id,name'])
            ->withCount(['elements' => fn ($q) => $q->whereIn('status', ['approved', 'funded', 'active'])])
            ->where('classification', '!=', 'confidential')
            ->findOrFail($id);

        return ApiResponse::success(PublicAllowlistTransformer::village($village));
    }

    public function villageAiProfile(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'village_name' => ['required', 'string', 'max:120'],
            'province_name' => ['nullable', 'string', 'max:120'],
            'county_name' => ['nullable', 'string', 'max:120'],
            'district_name' => ['nullable', 'string', 'max:120'],
        ]);

        $vName = $validated['village_name'];
        $pName = $validated['province_name'] ?? 'ایران';
        $cName = $validated['county_name'] ?? '';
        $dName = $validated['district_name'] ?? '';

        $existing = Village::with(['province:id,name', 'county:id,name'])
            ->where('classification', '!=', 'confidential')
            ->where('name', 'like', "%{$vName}%")
            ->first();

        if ($existing) {
            return ApiResponse::success([
                'source' => 'database',
                'village' => PublicAllowlistTransformer::village($existing),
                'ai_summary' => "مشخصات روستای {$existing->name} در استان {$existing->province?->name} از پایگاه داده رسمی سامانه بازیابی شد. بخش غالب پیشنهادی: {$existing->primary_sector} با امتیاز ترکیبی {$existing->composite_score}.",
            ]);
        }

        // 1. Try OpenAI (if configured) + OpenStreetMap Nominatim for accurate GPS coordinates & realistic village profile
        $lat = null;
        $lng = null;

        try {
            $qParts = array_filter([$vName, $cName, $pName, 'ایران']);
            $nomHttp = Http::timeout(4)->withHeaders(['User-Agent' => 'HezarRoostaPlatform/1.0']);
            if (app()->isLocal()) {
                $nomHttp = $nomHttp->withoutVerifying();
            }
            $nomResp = $nomHttp->get('https://nominatim.openstreetmap.org/search', [
                'format' => 'json',
                'limit' => 1,
                'q' => implode(', ', $qParts),
            ]);
            if ($nomResp->successful()) {
                $nomData = $nomResp->json();
                if (is_array($nomData) && isset($nomData[0]['lat'], $nomData[0]['lon'])) {
                    $lat = round((float) $nomData[0]['lat'], 5);
                    $lng = round((float) $nomData[0]['lon'], 5);
                }
            }
        } catch (\Throwable) {
            // Fall through to province center or OpenAI
        }

        $openAi = app(OpenAiClientService::class);
        if ($openAi->isLiveConfigured()) {
            $prompt = "برای روستای/شهر «{$vName}» در شهرستان «{$cName}» استان «{$pName}» ایران، یک برآورد فنی به فرمت JSON برگردان با کلیدهای: lat (عدد عرض جغرافیایی), lng (عدد طول جغرافیایی), population (عدد صحیح), active_workforce (عدد صحیح), water_status (یکی از abundant, moderate, scarce, critical), water_score (0-100), infrastructure_score (0-100), agriculture_capacity (0-100), livestock_capacity (0-100), fisheries_capacity (0-100), tourism_capacity (0-100), food_processing_capacity (0-100), market_access (0-100), social_readiness (0-100), primary_sector (یکی از agriculture, livestock, fisheries, tourism), ai_summary (دو جمله فارسی تحلیل اقلیمی و اقتصادی).";
            $aiRaw = $openAi->chat('تو تحلیلگر ارشد جغرافیایی و توسعه روستایی ایران هستی. فقط JSON معتبر برگردان.', $prompt, true, 650);
            if ($aiRaw) {
                $parsed = json_decode($aiRaw, true);
                if (is_array($parsed)) {
                    $finalLat = $lat ?? (isset($parsed['lat']) ? round((float) $parsed['lat'], 5) : 35.6892);
                    $finalLng = $lng ?? (isset($parsed['lng']) ? round((float) $parsed['lng'], 5) : 51.3890);

                    return ApiResponse::success([
                        'source' => 'openai_live',
                        'village' => [
                            'name' => $vName,
                            'province_name' => $pName,
                            'county_name' => $cName,
                            'district_name' => $dName,
                            'lat' => $finalLat,
                            'lng' => $finalLng,
                            'population' => (int) ($parsed['population'] ?? 1200),
                            'active_workforce' => (int) ($parsed['active_workforce'] ?? 540),
                            'water_status' => $parsed['water_status'] ?? 'moderate',
                            'water_score' => (float) ($parsed['water_score'] ?? 65),
                            'infrastructure_score' => (float) ($parsed['infrastructure_score'] ?? 68),
                            'agriculture_capacity' => (float) ($parsed['agriculture_capacity'] ?? 72),
                            'livestock_capacity' => (float) ($parsed['livestock_capacity'] ?? 60),
                            'fisheries_capacity' => (float) ($parsed['fisheries_capacity'] ?? 25),
                            'tourism_capacity' => (float) ($parsed['tourism_capacity'] ?? 55),
                            'food_processing_capacity' => (float) ($parsed['food_processing_capacity'] ?? 64),
                            'market_access' => (float) ($parsed['market_access'] ?? 65),
                            'social_readiness' => (float) ($parsed['social_readiness'] ?? 75),
                            'primary_sector' => $parsed['primary_sector'] ?? 'agriculture',
                        ],
                        'ai_summary' => $parsed['ai_summary'] ?? "تحلیل زنده مدل زبانی برای {$vName} تولید شد.",
                    ]);
                }
            }
        }

        // 2. Fallback: Province coordinates + deterministic village-specific offset
        $seed = abs(crc32($vName . $cName . $pName));
        if ($lat === null || $lng === null) {
            $provModel = Province::where('name', 'like', "%{$pName}%")->first();
            $baseLat = (float) ($provModel?->center_lat ?? 32.4279);
            $baseLng = (float) ($provModel?->center_lng ?? 53.6880);
            $latOffset = (($seed % 400) - 200) / 1000.0;
            $lngOffset = ((($seed >> 4) % 400) - 200) / 1000.0;
            $lat = round($baseLat + $latOffset, 5);
            $lng = round($baseLng + $lngOffset, 5);
        }

        $pop = 450 + ($seed % 2800);
        $workforce = (int) round($pop * 0.46);
        $waterScore = 45 + ($seed % 45);
        $infraScore = 50 + (($seed >> 2) % 42);
        $agri = 55 + (($seed >> 3) % 40);
        $live = 45 + (($seed >> 4) % 45);
        $fish = str_contains($pName, 'گیلان') || str_contains($pName, 'مازندران') || str_contains($pName, 'هرمزگان') || str_contains($pName, 'بوشهر') ? 75 : 25;
        $tour = 50 + (($seed >> 5) % 42);
        $foodProc = 48 + (($seed >> 6) % 44);

        return ApiResponse::success([
            'source' => 'ai_estimated',
            'village' => [
                'name' => $vName,
                'province_name' => $pName,
                'county_name' => $cName,
                'district_name' => $dName,
                'lat' => $lat,
                'lng' => $lng,
                'population' => $pop,
                'active_workforce' => $workforce,
                'water_status' => $waterScore >= 70 ? 'abundant' : ($waterScore >= 55 ? 'moderate' : 'scarce'),
                'water_score' => $waterScore,
                'infrastructure_score' => $infraScore,
                'agriculture_capacity' => $agri,
                'livestock_capacity' => $live,
                'fisheries_capacity' => $fish,
                'tourism_capacity' => $tour,
                'food_processing_capacity' => $foodProc,
                'market_access' => 62 + ($seed % 25),
                'social_readiness' => 70 + (($seed >> 2) % 22),
                'primary_sector' => $agri >= $live && $agri >= $tour ? 'agriculture' : ($live >= $tour ? 'livestock' : 'tourism'),
            ],
            'ai_summary' => "این برآورد و مختصات جغرافیایی ({$lat}, {$lng}) بر اساس موقعیت استان {$pName}" . ($cName ? " و شهرستان {$cName}" : '') . ' تولید شده است و پس از بازدید کمربسته روستا قابل نهایی‌سازی است.',
        ]);
    }

    public function projects(Request $request): JsonResponse
    {
        $query = Project::query()
            ->with(['company:id,name', 'village.province'])
            ->where('classification', '!=', 'confidential');

        if ($sector = $request->input('sector')) {
            $query->where('sector', $sector);
        }
        if ($status = $request->input('status')) {
            $query->where('status', $status);
        }

        $projects = $query->orderByDesc('id')->paginate((int) $request->input('per_page', 20));
        $items = collect($projects->items())->map(fn (Project $p) => PublicAllowlistTransformer::project($p));

        return ApiResponse::success($items, [
            'page' => $projects->currentPage(),
            'total' => $projects->total(),
        ]);
    }

    public function showProject(int $id): JsonResponse
    {
        $project = Project::with(['company:id,name', 'village.province'])
            ->where('classification', '!=', 'confidential')
            ->findOrFail($id);

        return ApiResponse::success(PublicAllowlistTransformer::project($project));
    }

    public function submitFeedback(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'village_id' => ['nullable', 'integer', 'exists:villages,id'],
            'project_id' => ['nullable', 'integer', 'exists:projects,id'],
            'category' => ['required', 'in:suggestion,complaint,question,appreciation'],
            'message' => ['required', 'string', 'min:5', 'max:2000'],
            'reporter_name' => ['nullable', 'string', 'max:120'],
            'reporter_contact' => ['nullable', 'string', 'max:120'],
        ]);

        $aiAnalysis = $this->aiGateway->analyzeFeedback($validated['message'], $validated['category']);
        $suggestedSector = $aiAnalysis['suggested_sector'] ?? null;
        $assignedCompany = $suggestedSector
            ? Organization::where('type', 'subsidiary')->where('sector', $suggestedSector)->first()
            : null;

        $trackingCode = 'HR-1405-' . strtoupper(Str::random(4));
        while (PublicFeedback::where('tracking_code', $trackingCode)->exists()) {
            $trackingCode = 'HR-1405-' . strtoupper(Str::random(4));
        }

        $feedback = PublicFeedback::create([
            'tracking_code' => $trackingCode,
            'village_id' => $validated['village_id'] ?? null,
            'project_id' => $validated['project_id'] ?? null,
            'category' => $validated['category'],
            'message' => $validated['message'],
            'reporter_name' => $validated['reporter_name'] ?? null,
            'reporter_contact' => $validated['reporter_contact'] ?? null,
            'status' => $assignedCompany ? 'assigned' : 'received',
            'assigned_company_id' => $assignedCompany?->id,
            'ai_analysis_json' => $aiAnalysis,
            'is_demo' => false,
        ]);

        if (! empty($validated['reporter_contact']) && preg_match('/^(?:\+98|0)9\d{9}$/', trim($validated['reporter_contact']))) {
            app(SmsGatewayService::class)->sendSms(
                trim($validated['reporter_contact']),
                "پیشنهاد/پیام شما در طرح هزار روستا ثبت شد. کد رهگیری: {$feedback->tracking_code}"
            );
        }

        return ApiResponse::success([
            'tracking_code' => $feedback->tracking_code,
            'status' => $feedback->status,
            'assigned_company' => $assignedCompany?->name,
            'created_at' => $feedback->created_at?->toIso8601String(),
        ], [], 201);
    }

    public function trackFeedback(string $trackingCode): JsonResponse
    {
        $feedback = PublicFeedback::with(['village:id,name', 'project:id,title', 'assignedCompany:id,name'])
            ->where('tracking_code', $trackingCode)
            ->firstOrFail();

        return ApiResponse::success(PublicAllowlistTransformer::feedbackTracking($feedback));
    }

    public function aiAsk(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'query' => ['required', 'string', 'min:2', 'max:1000'],
        ]);

        $result = $this->aiGateway->ragQuery($validated['query'], null, 'public');

        return ApiResponse::success($result);
    }
}
