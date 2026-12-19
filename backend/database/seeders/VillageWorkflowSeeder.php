<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\IAM\Models\Organization;
use App\Modules\Villages\Models\CompanyIndicator;
use App\Modules\Villages\Models\Village;
use App\Modules\Villages\Models\VillageElement;
use App\Modules\Villages\Models\VillageElementType;
use App\Modules\Villages\Models\VillageProfile;
use Illuminate\Database\Seeder;

class VillageWorkflowSeeder extends Seeder
{
    public function run(): void
    {
        $companies = Organization::query()->where('type', 'company')->get()->keyBy('sector');
        $kamarbasteh = User::query()
            ->whereHas('roleAssignments.role', fn ($q) => $q->where('name', 'village_lead'))
            ->first()
            ?? User::first();
        $admin = User::query()->where('email', 'admin@hezarroosta.ir')->first() ?? User::first();

        $sectors = ['agriculture', 'livestock', 'fisheries', 'tourism'];

        foreach ($sectors as $sector) {
            $orgId = $companies->get($sector)?->id;

            // General profile indicators (sum = 100)
            $generalSet = [
                ['code' => "{$sector}_water", 'title' => 'تأمین آب پایدار و منابع آبی', 'max_score' => 25, 'unit' => 'امتیاز', 'sort_order' => 1],
                ['code' => "{$sector}_infra", 'title' => 'زیرساخت، جاده دسترسی و برق', 'max_score' => 20, 'unit' => 'امتیاز', 'sort_order' => 2],
                ['code' => "{$sector}_workforce", 'title' => 'نیروی کار فعال و مشارکت اجتماعی', 'max_score' => 20, 'unit' => 'امتیاز', 'sort_order' => 3],
                ['code' => "{$sector}_market", 'title' => 'دسترسی به بازار و زنجیره فروش', 'max_score' => 15, 'unit' => 'امتیاز', 'sort_order' => 4],
                ['code' => "{$sector}_sector_cap", 'title' => 'ظرفیت پایه حوزه تخصصی در روستا', 'max_score' => 20, 'unit' => 'امتیاز', 'sort_order' => 5],
            ];

            foreach ($generalSet as $item) {
                CompanyIndicator::updateOrCreate(
                    ['organization_id' => $orgId, 'stage' => 'general', 'code' => $item['code']],
                    array_merge($item, [
                        'sector' => $sector,
                        'description' => 'شاخص ارزیابی عمومی تعریف‌شده توسط شرکت تخصصی (مجموع ۱۰۰ امتیاز)',
                        'is_required' => true,
                        'is_active' => true,
                        'created_by' => $admin?->id,
                        'is_demo' => true,
                    ])
                );
            }

            // Special profile indicators (sum = 100)
            $specialSet = [
                ['code' => "{$sector}_sp_units", 'title' => 'تعداد و ظرفیت واحدهای موجود قابل توسعه', 'max_score' => 30, 'unit' => 'واحد', 'sort_order' => 1],
                ['code' => "{$sector}_sp_expert", 'title' => 'تأییدیه فنی متخصص و دانای محلی روستا', 'max_score' => 25, 'unit' => 'امتیاز', 'sort_order' => 2],
                ['code' => "{$sector}_sp_land", 'title' => 'تأمین زمین، مجوزها و مالکیت شفاف', 'max_score' => 25, 'unit' => 'امتیاز', 'sort_order' => 3],
                ['code' => "{$sector}_sp_roi", 'title' => 'توجیه اقتصادی و بازگشت سرمایه پایدار', 'max_score' => 20, 'unit' => 'درصد', 'sort_order' => 4],
            ];

            foreach ($specialSet as $item) {
                CompanyIndicator::updateOrCreate(
                    ['organization_id' => $orgId, 'stage' => 'special', 'code' => $item['code']],
                    array_merge($item, [
                        'sector' => $sector,
                        'description' => 'شاخص ارزیابی اختصاصی مرحله شناسنامه خاص با مشارکت دانای روستا',
                        'is_required' => true,
                        'is_active' => true,
                        'created_by' => $admin?->id,
                        'is_demo' => true,
                    ])
                );
            }
        }

        // Configurable Village Element Types
        $elementTypes = [
            ['key' => 'ecotourism_lodge', 'title' => 'اقامتگاه بوم‌گردی و گردشگری', 'sector' => 'tourism', 'unit_label' => 'واحد اقامتی'],
            ['key' => 'greenhouse_unit', 'title' => 'واحد گلخانه و کشت متراکم', 'sector' => 'agriculture', 'unit_label' => 'گلخانه'],
            ['key' => 'livestock_farm', 'title' => 'واحد دامداری و پرورش دام سبک/سنگین', 'sector' => 'livestock', 'unit_label' => 'واحد دامی'],
            ['key' => 'fish_pond', 'title' => 'استخر پرورش آبزیان و شیلات', 'sector' => 'fisheries', 'unit_label' => 'استخر'],
            ['key' => 'rural_job', 'title' => 'شغل و کسب‌وکار خرد روستایی', 'sector' => 'agriculture', 'unit_label' => 'نفر-شغل'],
            ['key' => 'handicraft_workshop', 'title' => 'کارگاه صنایع‌دستی و فرآوری محلی', 'sector' => 'tourism', 'unit_label' => 'کارگاه'],
        ];

        foreach ($elementTypes as $et) {
            VillageElementType::updateOrCreate(
                ['key' => $et['key']],
                array_merge($et, [
                    'organization_id' => $companies->get($et['sector'])?->id,
                    'is_active' => true,
                    'created_by' => $admin?->id,
                    'is_demo' => true,
                ])
            );
        }

        // Seed realistic workflow stages on existing villages
        $stagesCycle = [
            'in_operations',
            'final_approved',
            'special_profile_submitted',
            'company_min_approved',
            'general_profile_submitted',
            'assigned_to_kamarbasteh',
            'provincial_nominated',
        ];

        $villages = Village::orderBy('id')->get();
        $ecotourismType = VillageElementType::where('key', 'ecotourism_lodge')->first();
        $greenhouseType = VillageElementType::where('key', 'greenhouse_unit')->first();

        foreach ($villages as $idx => $village) {
            $stage = $stagesCycle[$idx % count($stagesCycle)];
            $company = $companies->get($village->primary_sector) ?? $companies->first();

            $village->update([
                'workflow_stage' => $stage,
                'target_company_id' => $company?->id,
                'assigned_kamarbasteh_id' => $kamarbasteh?->id,
                'nominated_by' => $admin?->id,
                'general_human_score' => in_array($stage, ['general_profile_submitted', 'company_min_approved', 'special_profile_submitted', 'final_approved', 'in_operations'], true) ? 78.5 : null,
                'general_ai_score' => in_array($stage, ['general_profile_submitted', 'company_min_approved', 'special_profile_submitted', 'final_approved', 'in_operations'], true) ? 81.0 : null,
                'special_human_score' => in_array($stage, ['special_profile_submitted', 'final_approved', 'in_operations'], true) ? 84.0 : null,
                'special_ai_score' => in_array($stage, ['special_profile_submitted', 'final_approved', 'in_operations'], true) ? 82.5 : null,
            ]);

            if (in_array($stage, ['general_profile_submitted', 'company_min_approved', 'special_profile_submitted', 'final_approved', 'in_operations'], true)) {
                VillageProfile::updateOrCreate(
                    ['village_id' => $village->id, 'profile_type' => 'general'],
                    [
                        'organization_id' => $company?->id,
                        'filled_by' => $kamarbasteh?->id,
                        'details_json' => [
                            'has_ecotourism' => true,
                            'has_greenhouse' => true,
                            'has_livestock' => $village->primary_sector === 'livestock',
                            'has_fisheries' => $village->primary_sector === 'fisheries',
                            'field_notes' => 'بررسی میدانی اولیه توسط کمربسته انجام شد و ظرفیت‌های پایه تأیید گردید.',
                        ],
                        'human_total_score' => 78.5,
                        'ai_total_score' => 81.0,
                        'ai_summary' => 'تحلیل هوشمند: روستای هدف از نظر منابع آبی، نیروی کار محلی و دسترسی به بازار دارای حداقل امتیاز لازم برای ورود به شناسنامه خاص است.',
                        'status' => $stage === 'general_profile_submitted' ? 'submitted' : 'approved',
                        'submitted_at' => now()->subDays(4),
                        'reviewed_at' => $stage === 'general_profile_submitted' ? null : now()->subDays(3),
                        'is_demo' => true,
                    ]
                );
            }

            if (in_array($stage, ['special_profile_submitted', 'final_approved', 'in_operations'], true)) {
                VillageProfile::updateOrCreate(
                    ['village_id' => $village->id, 'profile_type' => 'special'],
                    [
                        'organization_id' => $company?->id,
                        'filled_by' => $kamarbasteh?->id,
                        'village_expert_name' => 'استاد حسین رضایی (معتمد و خبره کشاورزی روستا)',
                        'village_expert_role' => 'دانای محلی و خبره تولید',
                        'details_json' => [
                            'ecotourism_count' => 3,
                            'greenhouse_count' => 4,
                            'estimated_jobs' => 28,
                            'water_source_type' => 'چشمه و قنات بهسازی‌شده',
                        ],
                        'human_total_score' => 84.0,
                        'ai_total_score' => 82.5,
                        'ai_summary' => 'تحلیل هوشمند شناسنامه خاص: تطبیق داده‌های دانای روستا با شاخص‌های شرکت، توجیه اقتصادی و آمادگی عملیاتی را تأیید می‌کند.',
                        'status' => $stage === 'special_profile_submitted' ? 'submitted' : 'approved',
                        'submitted_at' => now()->subDays(2),
                        'reviewed_at' => $stage === 'special_profile_submitted' ? null : now()->subDay(),
                        'is_demo' => true,
                    ]
                );
            }

            if ($stage === 'in_operations' && $greenhouseType && $ecotourismType) {
                VillageElement::updateOrCreate(
                    ['village_id' => $village->id, 'title' => "گلخانه هیدروپونیک گیاهان دارویی ({$village->name})"],
                    [
                        'element_type_id' => $greenhouseType->id,
                        'organization_id' => $company?->id,
                        'introduced_by' => $kamarbasteh?->id,
                        'beneficiary_name' => 'تعاونی بهره‌برداران جوان روستا',
                        'support_type' => 'facility',
                        'requested_amount' => 1500000000,
                        'approved_amount' => 1200000000,
                        'quantity' => 2,
                        'status' => 'funded',
                        'notes' => 'معرفی‌شده توسط کمربسته پس از تأیید نهایی جهت دریافت تسهیلات تجهیز گلخانه',
                        'approved_by' => $admin?->id,
                        'approved_at' => now(),
                        'is_demo' => true,
                    ]
                );

                VillageElement::updateOrCreate(
                    ['village_id' => $village->id, 'title' => "اقامتگاه بوم‌گردی سنتی ({$village->name})"],
                    [
                        'element_type_id' => $ecotourismType->id,
                        'organization_id' => $company?->id,
                        'introduced_by' => $kamarbasteh?->id,
                        'beneficiary_name' => 'خانواده مرادی',
                        'support_type' => 'service',
                        'requested_amount' => 650000000,
                        'approved_amount' => 650000000,
                        'quantity' => 1,
                        'status' => 'active',
                        'notes' => 'تأییدشده برای دریافت خدمات برندینگ، آموزش و اتصال به درگاه رزرو',
                        'approved_by' => $admin?->id,
                        'approved_at' => now(),
                        'is_demo' => true,
                    ]
                );
            }
        }

        // Ensure each province/region has dedicated Kamarbasteh users rather than falling back to admin
        $this->call(KamarbastehSeeder::class);
    }
}
