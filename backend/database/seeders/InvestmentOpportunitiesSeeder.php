<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\IAM\Models\Organization;
use App\Modules\Investments\Models\InvestmentInquiry;
use App\Modules\Investments\Models\InvestmentOpportunity;
use App\Modules\Villages\Models\Village;
use Illuminate\Database\Seeder;

class InvestmentOpportunitiesSeeder extends Seeder
{
    public function run(): void
    {
        $companies = Organization::query()->where('type', 'company')->get()->keyBy('sector');
        $admin = User::query()->where('email', 'admin@hezarroosta.ir')->first() ?? User::first();
        $villages = Village::query()->with('province')->orderByDesc('composite_score')->get();

        if ($villages->isEmpty()) {
            return;
        }

        $samples = [
            [
                'code' => 'INV-1405-01',
                'sector' => 'agriculture',
                'title' => 'توسعه مجتمع گلخانه هیدروپونیک و فرآوری گیاهان دارویی',
                'summary' => 'احداث و بهره‌برداری از فاز دوم گلخانه‌های هوشمند با سیستم آبیاری قطره‌ای و واحد بسته‌بندی صادراتی با مشارکت بهره‌برداران محلی.',
                'description' => 'این طرح بر اساس ظرفیت‌های تأییدشده در شناسنامه عمومی و خاص روستا، با هدف تولید محصولات گلخانه‌ای با ارزش افزوده بالا، کاهش مصرف آب تا ۶۰ درصد و ایجاد زنجیره فروش مستقیم طراحی شده است. تحلیل هوش مصنوعی این فرصت را از نظر منابع آبی، دسترسی به بازار و آمادگی اجتماعی در سطح مطلوب ارزیابی کرده است.',
                'required_capital' => 4500000000,
                'min_investment' => 250000000,
                'raised_capital' => 1850000000,
                'expected_roi_pct' => 34.5,
                'payback_months' => 22,
                'risk_level' => 'low',
                'ai_confidence_score' => 88.5,
                'cover_image_url' => '/intro/village-real.jpg',
                'status' => 'published',
                'is_featured' => true,
            ],
            [
                'code' => 'INV-1405-02',
                'sector' => 'tourism',
                'title' => 'شبکه اقامتگاه‌های بوم‌گردی و بازارچه صنایع‌دستی',
                'summary' => 'مرمت خانه‌های اصیل روستایی و راه‌اندازی واحدهای اقامتی بوم‌گردی همراه با مسیرهای طبیعت‌گردی و فروش مستقیم محصولات بومی.',
                'description' => 'با تکیه بر جاذبه‌های طبیعی، معماری بومی و تأییدیه دانای محلی روستا، این فرصت امکان ایجاد درآمد پایدار چهارفصل از گردشگری تجربه‌محور را فراهم می‌کند. زیرساخت‌های پایه و راه دسترسی در وضعیت مطلوب قرار دارند.',
                'required_capital' => 2800000000,
                'min_investment' => 150000000,
                'raised_capital' => 1100000000,
                'expected_roi_pct' => 31.0,
                'payback_months' => 26,
                'risk_level' => 'medium',
                'ai_confidence_score' => 82.0,
                'cover_image_url' => '/intro/tehran-alborz.jpg',
                'status' => 'published',
                'is_featured' => true,
            ],
            [
                'code' => 'INV-1405-03',
                'sector' => 'livestock',
                'title' => 'تعاونی مدرن پرورش دام سبک و لبنیات ارگانیک',
                'summary' => 'ایجاد واحد استاندارد پرورش دام، جمع‌آوری شیر و تولید لبنیات سنتی با برندینگ مشترک روستایی.',
                'description' => 'بهره‌گیری از مراتع طبیعی منطقه و دانش بومی دامداران، امکان افزایش بهره‌وری تولید شیر و گوشت را با هزینه تمام‌شده رقابتی فراهم می‌کند. مدل مشارکت به‌صورت سرمایه در گردش و تجهیز واحد است.',
                'required_capital' => 3600000000,
                'min_investment' => 200000000,
                'raised_capital' => 950000000,
                'expected_roi_pct' => 29.5,
                'payback_months' => 28,
                'risk_level' => 'medium',
                'ai_confidence_score' => 79.5,
                'cover_image_url' => '/intro/village-real.jpg',
                'status' => 'published',
                'is_featured' => true,
            ],
            [
                'code' => 'INV-1405-04',
                'sector' => 'fisheries',
                'title' => 'مزرعه پرورش آبزیان و زنجیره سرد روستایی',
                'summary' => 'تکمیل استخرهای پرورش ماهی با هوادهی هوشمند و راه‌اندازی سردخانه محلی جهت عرضه مستقیم به بازارهای منطقه‌ای.',
                'description' => 'بر اساس منابع آبی پایدار و ظرفیت شناسایی‌شده توسط شرکت تخصصی شیلات، این طرح با تمرکز بر کاهش تلفات و ایجاد زنجیره سرد، حاشیه سود مناسبی برای سرمایه‌گذاران و اشتغال مستقیم برای جوانان روستا ایجاد می‌کند.',
                'required_capital' => 5200000000,
                'min_investment' => 300000000,
                'raised_capital' => 2400000000,
                'expected_roi_pct' => 38.0,
                'payback_months' => 24,
                'risk_level' => 'medium',
                'ai_confidence_score' => 85.0,
                'cover_image_url' => '/intro/iran-satellite.jpg',
                'status' => 'published',
                'is_featured' => false,
            ],
            [
                'code' => 'INV-1405-05',
                'sector' => 'agriculture',
                'title' => 'احداث واحد سورتینگ، بسته‌بندی و خشک‌کن محصولات باغی',
                'summary' => 'پیشنهاد هوش مصنوعی جهت جلوگیری از ضایعات کشاورزی و افزایش ارزش افزوده محصولات باغی روستا.',
                'description' => 'این پیش‌نویس به‌صورت خودکار توسط هوش مصنوعی از داده‌های شناسنامه روستا استخراج شده و در انتظار بازبینی و تأیید نهایی مدیر برای انتشار در درگاه عمومی است.',
                'required_capital' => 2100000000,
                'min_investment' => 100000000,
                'raised_capital' => 0,
                'expected_roi_pct' => 27.5,
                'payback_months' => 20,
                'risk_level' => 'low',
                'ai_confidence_score' => 81.5,
                'cover_image_url' => '/intro/village-real.jpg',
                'status' => 'pending_review',
                'is_featured' => false,
            ],
        ];

        foreach ($samples as $idx => $s) {
            $village = $villages->firstWhere('primary_sector', $s['sector']) ?? $villages[$idx % $villages->count()];
            $company = $companies->get($s['sector']) ?? $companies->first();

            $opp = InvestmentOpportunity::updateOrCreate(
                ['code' => $s['code']],
                array_merge($s, [
                    'village_id' => $village->id,
                    'organization_id' => $company?->id,
                    'ai_generated' => true,
                    'ai_analysis_json' => [
                        'strengths' => [
                            "ظرفیت مناسب روستای {$village->name} در حوزه تخصصی",
                            'هم‌راستایی با شاخص‌های ۱۰۰ امتیازی شرکت و نیروی کار محلی',
                            'دسترسی مناسب به بازارهای منطقه‌ای و زنجیره فروش',
                        ],
                        'risks' => [
                            'نوسان فصلی قیمت نهاده‌ها و هزینه‌های لجستیک',
                            'ضرورت پایش مستمر مصرف آب و استانداردهای کیفیت',
                        ],
                        'data_sources' => [
                            'شناسنامه عمومی و خاص روستا',
                            'امتیاز ترکیبی کمربسته و ارزیابی AI',
                        ],
                        'recommendation' => 'مناسب برای مشارکت مرحله‌ای با نظارت شرکت تخصصی متولی',
                    ],
                    'published_at' => $s['status'] === 'published' ? now()->subDays(5 - $idx) : null,
                    'created_by' => $admin?->id,
                    'approved_by' => $s['status'] === 'published' ? $admin?->id : null,
                    'is_demo' => true,
                ])
            );

            if ($idx === 0) {
                InvestmentInquiry::updateOrCreate(
                    ['tracking_code' => 'INVQ-1405-1001'],
                    [
                        'opportunity_id' => $opp->id,
                        'full_name' => 'مهدی کاظمی',
                        'phone' => '09120001122',
                        'email' => 'm.kazemi@example.com',
                        'company_or_org' => 'گروه سرمایه‌گذاری توسعه سبز',
                        'estimated_budget' => 1000000000,
                        'inquiry_type' => 'register_interest',
                        'question_text' => 'مایل به بررسی طرح توجیهی و نحوه تضمین بازگشت سرمایه در فاز دوم هستم.',
                        'status' => 'new',
                        'is_demo' => true,
                    ]
                );
            } elseif ($idx === 1) {
                InvestmentInquiry::updateOrCreate(
                    ['tracking_code' => 'INVQ-1405-1002'],
                    [
                        'opportunity_id' => $opp->id,
                        'full_name' => 'سارا رضوانی',
                        'phone' => '09120003344',
                        'email' => 's.rezvani@example.com',
                        'estimated_budget' => 350000000,
                        'inquiry_type' => 'question',
                        'question_text' => 'آیا مجوزهای میراث فرهنگی و گردشگری برای واحدهای بوم‌گردی اخذ شده است؟',
                        'status' => 'contacted',
                        'admin_response' => 'بله، تأییدیه اولیه در مرحله شناسنامه خاص دریافت شده و جلسه آنلاین هماهنگ می‌گردد.',
                        'responded_at' => now()->subDay(),
                        'is_demo' => true,
                    ]
                );
            }
        }
    }
}
