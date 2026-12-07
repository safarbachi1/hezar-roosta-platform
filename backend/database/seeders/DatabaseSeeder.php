<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\Effectiveness\Models\EffectivenessBaseline;
use App\Modules\Effectiveness\Models\EffectivenessEvaluation;
use App\Modules\IAM\Models\County;
use App\Modules\IAM\Models\Organization;
use App\Modules\IAM\Models\Permission;
use App\Modules\IAM\Models\Province;
use App\Modules\IAM\Models\Role;
use App\Modules\IAM\Models\UserRoleAssignment;
use App\Modules\Projects\Models\Project;
use App\Modules\Projects\Models\ProjectAiEvaluation;
use App\Modules\Projects\Models\ProjectDiscrepancy;
use App\Modules\Projects\Models\ProjectMilestone;
use App\Modules\Projects\Models\ProjectReport;
use App\Modules\Projects\Models\ProjectStatusHistory;
use App\Modules\PublicPortal\Models\PublicFeedback;
use App\Modules\Support\Models\InternalMessage;
use App\Modules\Support\Models\NotificationItem;
use App\Modules\Support\Models\Ticket;
use App\Modules\Support\Models\TicketMessage;
use App\Modules\Villages\Models\ScoringCriterion;
use App\Modules\Villages\Models\Village;
use App\Modules\Villages\Models\VillageReview;
use App\Modules\Villages\Services\VillageScoringService;
use App\Support\AuditLogger;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Organizations (Holding + 4 Subsidiary Companies - OD-07)
        $holding = Organization::create([
            'name' => 'هلدینگ اقتصاد مردمی هزار روستا',
            'slug' => 'hezar-roosta-holding',
            'type' => 'holding',
            'sector' => 'holding',
            'national_id' => '14000000001',
            'description' => 'نهاد راهبری و نظارت عالیه طرح تحول اقتصادی هزار روستا',
            'is_active' => true,
            'is_demo' => true,
        ]);

        $agriCompany = Organization::create([
            'name' => 'شرکت کشت و صنعت مردمی',
            'slug' => 'agri-company',
            'type' => 'subsidiary',
            'sector' => 'agriculture',
            'parent_id' => $holding->id,
            'national_id' => '14000000002',
            'description' => 'شرکت تخصصی کشاورزی، زنجیره ارزش باغی و کشت گلخانه‌ای',
            'is_active' => true,
            'is_demo' => true,
        ]);

        $livestockCompany = Organization::create([
            'name' => 'شرکت دامپروری پایدار روستا',
            'slug' => 'livestock-company',
            'type' => 'subsidiary',
            'sector' => 'livestock',
            'parent_id' => $holding->id,
            'national_id' => '14000000003',
            'description' => 'شرکت تخصصی دامپروری، لبنیات و اصلاح نژاد بومی',
            'is_active' => true,
            'is_demo' => true,
        ]);

        $fisheriesCompany = Organization::create([
            'name' => 'شرکت آبزیان اقتصاد مردمی',
            'slug' => 'fisheries-company',
            'type' => 'subsidiary',
            'sector' => 'fisheries',
            'parent_id' => $holding->id,
            'national_id' => '14000000004',
            'description' => 'شرکت تخصصی پرورش ماهی و تکثیر آبزیان پایدار',
            'is_active' => true,
            'is_demo' => true,
        ]);

        $tourismCompany = Organization::create([
            'name' => 'شرکت بوم‌گردی هزار روستا',
            'slug' => 'tourism-company',
            'type' => 'subsidiary',
            'sector' => 'tourism',
            'parent_id' => $holding->id,
            'national_id' => '14000000005',
            'description' => 'شرکت تخصصی گردشگری روستایی، صنایع‌دستی و بوم‌گردی',
            'is_active' => true,
            'is_demo' => true,
        ]);

        // 2. All 31 Official Iran Provinces & Key Counties (Standard Iran Administrative Divisions)
        $gilan = Province::create(['name' => 'گیلان', 'code' => 'IR-GIL', 'center_lat' => 37.2808, 'center_lng' => 49.5832, 'is_demo' => true]);
        $fars = Province::create(['name' => 'فارس', 'code' => 'IR-FRS', 'center_lat' => 29.5918, 'center_lng' => 52.5837, 'is_demo' => true]);
        $khorasan = Province::create(['name' => 'خراسان رضوی', 'code' => 'IR-KHR', 'center_lat' => 36.2605, 'center_lng' => 59.6168, 'is_demo' => true]);
        $kerman = Province::create(['name' => 'کرمان', 'code' => 'IR-KRM', 'center_lat' => 30.2839, 'center_lng' => 57.0834, 'is_demo' => true]);
        $khuzestan = Province::create(['name' => 'خوزستان', 'code' => 'IR-KHZ', 'center_lat' => 31.3183, 'center_lng' => 48.6706, 'is_demo' => true]);
        $azerbaijan = Province::create(['name' => 'آذربایجان شرقی', 'code' => 'IR-EAZ', 'center_lat' => 38.0962, 'center_lng' => 46.2738, 'is_demo' => true]);
        $hormozgan = Province::create(['name' => 'هرمزگان', 'code' => 'IR-HRM', 'center_lat' => 27.1832, 'center_lng' => 56.2666, 'is_demo' => true]);

        $remainingProvinces = [
            ['تهران', 'IR-TEH', 35.6892, 51.3890, ['تهران', 'دماوند', 'فیروزکوه']],
            ['اصفهان', 'IR-ISF', 32.6539, 51.6660, ['اصفهان', 'کاشان', 'سمیرم']],
            ['آذربایجان غربی', 'IR-WAZ', 37.5527, 45.0761, ['ارومیه', 'خوی', 'مهاباد']],
            ['مازندران', 'IR-MZN', 36.5659, 53.0586, ['ساری', 'آمل', 'رامسر']],
            ['یزد', 'IR-YZD', 31.8974, 54.3569, ['یزد', 'تفت', 'مهریز']],
            ['سیستان و بلوچستان', 'IR-SBL', 29.4963, 60.8629, ['زاهدان', 'چابهار', 'زابل']],
            ['کردستان', 'IR-KRD', 35.3149, 46.9988, ['سنندج', 'مریوان', 'بانه']],
            ['همدان', 'IR-HMD', 34.7992, 48.5146, ['همدان', 'ملایر', 'تویسرکان']],
            ['لرستان', 'IR-LRS', 33.4878, 48.3558, ['خرم‌آباد', 'بروجرد', 'الیگودرز']],
            ['کرمانشاه', 'IR-KRH', 34.3142, 47.0650, ['کرمانشاه', 'پاوه', 'اسلام‌آباد غرب']],
            ['گلستان', 'IR-GLS', 36.8427, 54.4439, ['گرگان', 'گنبد کاووس', 'مینودشت']],
            ['سمنان', 'IR-SMN', 35.5769, 53.3920, ['سمنان', 'شاهرود', 'دامغان']],
            ['قم', 'IR-QOM', 34.6416, 50.8746, ['قم', 'کهک', 'جعفرآباد']],
            ['مرکزی', 'IR-MKZ', 34.0954, 49.7013, ['اراک', 'ساوه', 'محلات']],
            ['قزوین', 'IR-QAZ', 36.2688, 50.0041, ['قزوین', 'تاکستان', 'الموت']],
            ['زنجان', 'IR-ZJN', 36.6736, 48.4787, ['زنجان', 'ابهر', 'طارم']],
            ['اردبیل', 'IR-ARD', 38.2498, 48.2933, ['اردبیل', 'مشگین‌شهر', 'سرعین']],
            ['البرز', 'IR-ALB', 35.8400, 50.9391, ['کرج', 'طالقان', 'ساوجبلاغ']],
            ['چهارمحال و بختیاری', 'IR-CHB', 32.3256, 50.8644, ['شهرکرد', 'کوهرنگ', 'لردگان']],
            ['کهگیلویه و بویراحمد', 'IR-KBG', 30.6684, 51.5875, ['یاسوج', 'دنا', 'گچساران']],
            ['ایلام', 'IR-ILM', 33.6374, 46.4227, ['ایلام', 'دهلران', 'دره‌شهر']],
            ['بوشهر', 'IR-BSH', 28.9234, 50.8203, ['بوشهر', 'دشتستان', 'کنگان']],
            ['خراسان جنوبی', 'IR-KHS', 32.8663, 59.2211, ['بیرجند', 'فردوس', 'طبس']],
            ['خراسان شمالی', 'IR-KHN', 37.4747, 57.3290, ['بجنورد', 'شیروان', 'اسفراین']],
        ];
        foreach ($remainingProvinces as [$pName, $pCode, $pLat, $pLng, $countyNames]) {
            $prov = Province::create(['name' => $pName, 'code' => $pCode, 'center_lat' => $pLat, 'center_lng' => $pLng, 'is_demo' => true]);
            foreach ($countyNames as $idx => $cName) {
                County::create([
                    'province_id' => $prov->id,
                    'name' => $cName,
                    'code' => str_replace('IR-', '', $pCode) . '-' . ($idx + 1),
                    'is_demo' => true,
                ]);
            }
        }

        $cFuman = County::create(['province_id' => $gilan->id, 'name' => 'فومن', 'code' => 'GIL-FUM', 'is_demo' => true]);
        $cAstaneh = County::create(['province_id' => $gilan->id, 'name' => 'آستانه اشرفیه', 'code' => 'GIL-AST', 'is_demo' => true]);
        $cShiraz = County::create(['province_id' => $fars->id, 'name' => 'شیراز', 'code' => 'FRS-SHZ', 'is_demo' => true]);
        $cNeyshabur = County::create(['province_id' => $khorasan->id, 'name' => 'نیشابور', 'code' => 'KHR-NEY', 'is_demo' => true]);
        $cShahrBabak = County::create(['province_id' => $kerman->id, 'name' => 'شهربابک', 'code' => 'KRM-SHB', 'is_demo' => true]);
        $cMahan = County::create(['province_id' => $kerman->id, 'name' => 'کرمان', 'code' => 'KRM-KRM', 'is_demo' => true]);
        $cDashtAzadegan = County::create(['province_id' => $khuzestan->id, 'name' => 'دشت آزادگان', 'code' => 'KHZ-DAZ', 'is_demo' => true]);
        $cOsku = County::create(['province_id' => $azerbaijan->id, 'name' => 'اسکو', 'code' => 'EAZ-OSK', 'is_demo' => true]);
        $cMarand = County::create(['province_id' => $azerbaijan->id, 'name' => 'مرند', 'code' => 'EAZ-MRN', 'is_demo' => true]);
        $cQeshm = County::create(['province_id' => $hormozgan->id, 'name' => 'قشم', 'code' => 'HRM-QSM', 'is_demo' => true]);

        // 3. Permissions & Roles
        $permDefs = [
            ['name' => 'iam.manage', 'module' => 'IAM', 'description' => 'مدیریت کاربران، نقش‌ها و انتساب‌ها'],
            ['name' => 'audit.view', 'module' => 'IAM', 'description' => 'مشاهده گزارش ممیزی تغییرناپذیر'],
            ['name' => 'villages.view', 'module' => 'Villages', 'description' => 'مشاهده شناسنامه روستاها'],
            ['name' => 'villages.manage', 'module' => 'Villages', 'description' => 'ویرایش شناسنامه روستاها'],
            ['name' => 'villages.score', 'module' => 'Villages', 'description' => 'تنظیم وزن معیارهای امتیازدهی'],
            ['name' => 'projects.view', 'module' => 'Projects', 'description' => 'مشاهده پروژه‌ها'],
            ['name' => 'projects.create', 'module' => 'Projects', 'description' => 'ایجاد پیشنهاد پروژه'],
            ['name' => 'projects.approve', 'module' => 'Projects', 'description' => 'تصویب پروژه'],
            ['name' => 'projects.view_financials', 'module' => 'Projects', 'description' => 'مشاهده اطلاعات مالی'],
            ['name' => 'projects.view_confidential', 'module' => 'Projects', 'description' => 'مشاهده پروژه‌های محرمانه'],
            ['name' => 'reports.submit', 'module' => 'Projects', 'description' => 'ثبت گزارش میدانی'],
            ['name' => 'reports.inspect', 'module' => 'Projects', 'description' => 'بازرسی و تأیید گزارش'],
            ['name' => 'effectiveness.evaluate', 'module' => 'Effectiveness', 'description' => 'ارزیابی اثربخشی و خوداتکایی'],
            ['name' => 'support.manage', 'module' => 'Support', 'description' => 'مدیریت تیکت‌ها و SLA'],
        ];
        $perms = [];
        foreach ($permDefs as $pd) {
            $perms[$pd['name']] = Permission::create($pd);
        }

        $roleSpecs = [
            'holding_admin' => ['مدیر کل سامانه هلدینگ', array_keys($perms)],
            'holding_exec' => ['مدیر اجرایی / هیئت‌مدیره هلدینگ', ['audit.view', 'villages.view', 'villages.score', 'projects.view', 'projects.approve', 'projects.view_financials', 'projects.view_confidential', 'reports.inspect', 'effectiveness.evaluate']],
            'company_ceo' => ['مدیرعامل شرکت تابعه', ['villages.view', 'projects.view', 'projects.create', 'projects.approve', 'projects.view_financials', 'projects.view_confidential', 'reports.inspect', 'support.manage']],
            'company_pm' => ['مدیر پروژه شرکت تابعه', ['villages.view', 'projects.view', 'projects.create', 'projects.view_financials', 'projects.view_confidential', 'reports.submit']],
            'provincial_rep' => ['نماینده استانی', ['villages.view', 'villages.manage', 'projects.view']],
            'village_lead' => ['راهبر / دهیار روستا', ['villages.view', 'projects.view']],
            'executor' => ['مجری میدانی پروژه', ['villages.view', 'projects.view', 'reports.submit']],
            'supervisor' => ['ناظر فنی و کیفیت (QA)', ['villages.view', 'projects.view', 'projects.approve', 'projects.view_financials', 'projects.view_confidential', 'reports.inspect', 'effectiveness.evaluate']],
            'evaluator' => ['ارزیاب اثربخشی و پایداری', ['villages.view', 'projects.view', 'projects.view_financials', 'projects.view_confidential', 'effectiveness.evaluate']],
            'support_agent' => ['کارشناس پشتیبانی و پاسخ‌گویی', ['villages.view', 'support.manage']],
        ];

        $roles = [];
        foreach ($roleSpecs as $slug => [$display, $permNames]) {
            $role = Role::create([
                'name' => $slug,
                'display_name' => $display,
                'is_system' => true,
            ]);
            $role->permissions()->sync(collect($permNames)->map(fn ($p) => $perms[$p]->id));
            $roles[$slug] = $role;
        }

        // 4. Demo Users (strong bcrypt/Argon hashed passwords)
        $demoUsersData = [
            'holding_admin' => ['علی محمدی (مدیر سامانه)', 'holding_admin', 'admin@hezarroosta.ir', 'Demo@Admin1405!', true, 'JBSWY3DPEHPK3PXP'],
            'holding_exec' => ['دکتر سارا کریمی (هیئت‌مدیره)', 'holding_exec', 'exec@hezarroosta.ir', 'Demo@Exec1405!', true, 'JBSWY3DPEHPK3PXQ'],
            'company_ceo_agri' => ['مهندس رضا اکبری (مدیرعامل کشت و صنعت)', 'ceo_agri', 'ceo.agri@hezarroosta.ir', 'Demo@CeoAgri1405!', true, 'JBSWY3DPEHPK3PXR'],
            'company_ceo_live' => ['مهندس مریم رضایی (مدیرعامل دامپروری)', 'ceo_live', 'ceo.livestock@hezarroosta.ir', 'Demo@CeoLive1405!', true, 'JBSWY3DPEHPK3PXS'],
            'company_pm_agri' => ['حسین ناصری (مدیر پروژه کشاورزی)', 'pm_agri', 'pm.agri@hezarroosta.ir', 'Demo@PmAgri1405!', false, null],
            'company_pm_fish' => ['ندا قاسمی (مدیر پروژه شیلات)', 'pm_fish', 'pm.fish@hezarroosta.ir', 'Demo@PmFish1405!', false, null],
            'provincial_rep_gilan' => ['جواد حسینی (نماینده استان گیلان)', 'rep_gilan', 'rep.gilan@hezarroosta.ir', 'Demo@RepGilan1405!', false, null],
            'provincial_rep_fars' => ['لیلا شیرازی (نماینده استان فارس)', 'rep_fars', 'rep.fars@hezarroosta.ir', 'Demo@RepFars1405!', false, null],
            'village_lead' => ['محمد تقی‌پور (راهبر ماسوله)', 'lead_masouleh', 'lead.masouleh@hezarroosta.ir', 'Demo@Lead1405!', false, null],
            'executor_agri' => ['کاظم فرهادی (مجری کشاورزی)', 'executor_agri', 'executor.agri@hezarroosta.ir', 'Demo@ExecAgri1405!', false, null],
            'executor_fish' => ['بهرام دریانورد (مجری شیلات)', 'executor_fish', 'executor.fish@hezarroosta.ir', 'Demo@ExecFish1405!', false, null],
            'supervisor' => ['مهندس امیر صادقی (ناظر فنی)', 'supervisor_north', 'supervisor.north@hezarroosta.ir', 'Demo@Super1405!', true, 'JBSWY3DPEHPK3PXT'],
            'evaluator' => ['دکتر فاطمه علوی (ارزیاب اثربخشی)', 'evaluator', 'evaluator@hezarroosta.ir', 'Demo@Eval1405!', false, null],
            'support_agent' => ['زهرا مرادی (پشتیبان سامانه)', 'support_agent', 'support@hezarroosta.ir', 'Demo@Support1405!', false, null],
        ];

        $users = [];
        foreach ($demoUsersData as $key => [$name, $username, $email, $plainPassword, $mfaEnabled, $secret]) {
            $users[$key] = User::create([
                'name' => $name,
                'username' => $username,
                'email' => $email,
                'password' => Hash::make($plainPassword),
                'mfa_enabled' => $mfaEnabled,
                'mfa_secret' => $secret,
                'is_active' => true,
                'is_demo' => true,
            ]);
        }

        // 5. Scoring Criteria (OD-01)
        $criteria = [
            ['key' => 'population_workforce', 'label' => 'جمعیت و نیروی کار فعال', 'weight_pct' => 15, 'formula_type' => 'linear', 'formula_params' => ['target_population' => 2500]],
            ['key' => 'water_soil', 'label' => 'منابع آب و خاک', 'weight_pct' => 20, 'formula_type' => 'threshold', 'formula_params' => ['critical_penalty' => 15]],
            ['key' => 'sector_capacity', 'label' => 'ظرفیت تخصصی (کشاورزی/دامداری/شیلات/گردشگری)', 'weight_pct' => 25, 'formula_type' => 'max_sector', 'formula_params' => []],
            ['key' => 'infrastructure', 'label' => 'زیرساخت و دسترسی', 'weight_pct' => 15, 'formula_type' => 'linear', 'formula_params' => []],
            ['key' => 'market_access', 'label' => 'دسترسی به بازار و زنجیره فروش', 'weight_pct' => 15, 'formula_type' => 'linear', 'formula_params' => []],
            ['key' => 'social_readiness', 'label' => 'آمادگی اجتماعی و راهبر محلی', 'weight_pct' => 10, 'formula_type' => 'linear', 'formula_params' => []],
        ];
        foreach ($criteria as $c) {
            ScoringCriterion::create(array_merge($c, [
                'is_active' => true,
                'updated_by' => $users['holding_admin']->id,
                'is_demo' => true,
            ]));
        }

        // 6. 14 Real Iranian Villages across 7 Provinces
        $villagesInput = [
            ['code' => 'VIL-GIL-01', 'name' => 'ماسوله', 'province' => $gilan, 'county' => $cFuman, 'lat' => 37.1553, 'lng' => 48.9897, 'pop' => 1450, 'wf' => 720, 'water' => 'abundant', 'ws' => 88, 'infra' => 78, 'ag' => 65, 'lv' => 55, 'fi' => 30, 'tr' => 96, 'mkt' => 82, 'soc' => 91, 'sector' => 'tourism', 'status' => 'selected'],
            ['code' => 'VIL-GIL-02', 'name' => 'بندر کیاشهر', 'province' => $gilan, 'county' => $cAstaneh, 'lat' => 37.4222, 'lng' => 49.9486, 'pop' => 2800, 'wf' => 1350, 'water' => 'abundant', 'ws' => 90, 'infra' => 80, 'ag' => 74, 'lv' => 48, 'fi' => 94, 'tr' => 75, 'mkt' => 85, 'soc' => 84, 'sector' => 'fisheries', 'status' => 'selected'],
            ['code' => 'VIL-FRS-01', 'name' => 'قلات', 'province' => $fars, 'county' => $cShiraz, 'lat' => 29.7989, 'lng' => 52.3267, 'pop' => 2400, 'wf' => 1120, 'water' => 'moderate', 'ws' => 68, 'infra' => 76, 'ag' => 82, 'lv' => 60, 'fi' => 20, 'tr' => 90, 'mkt' => 88, 'soc' => 85, 'sector' => 'agriculture', 'status' => 'selected'],
            ['code' => 'VIL-FRS-02', 'name' => 'دشت ارژن', 'province' => $fars, 'county' => $cShiraz, 'lat' => 29.6606, 'lng' => 51.9814, 'pop' => 1950, 'wf' => 960, 'water' => 'moderate', 'ws' => 64, 'infra' => 70, 'ag' => 70, 'lv' => 91, 'fi' => 25, 'tr' => 65, 'mkt' => 76, 'soc' => 80, 'sector' => 'livestock', 'status' => 'selected'],
            ['code' => 'VIL-KHR-01', 'name' => 'کنگ', 'province' => $khorasan, 'county' => $cNeyshabur, 'lat' => 36.3228, 'lng' => 59.2225, 'pop' => 1700, 'wf' => 840, 'water' => 'moderate', 'ws' => 70, 'infra' => 72, 'ag' => 75, 'lv' => 64, 'fi' => 15, 'tr' => 89, 'mkt' => 79, 'soc' => 88, 'sector' => 'tourism', 'status' => 'selected'],
            ['code' => 'VIL-KHR-02', 'name' => 'خرو علیا', 'province' => $khorasan, 'county' => $cNeyshabur, 'lat' => 36.1219, 'lng' => 59.0764, 'pop' => 2600, 'wf' => 1280, 'water' => 'moderate', 'ws' => 66, 'infra' => 74, 'ag' => 90, 'lv' => 68, 'fi' => 10, 'tr' => 62, 'mkt' => 83, 'soc' => 82, 'sector' => 'agriculture', 'status' => 'selected'],
            ['code' => 'VIL-KRM-01', 'name' => 'میمند', 'province' => $kerman, 'county' => $cShahrBabak, 'lat' => 30.2261, 'lng' => 55.3772, 'pop' => 980, 'wf' => 450, 'water' => 'scarce', 'ws' => 44, 'infra' => 62, 'ag' => 52, 'lv' => 84, 'fi' => 5, 'tr' => 95, 'mkt' => 68, 'soc' => 90, 'sector' => 'tourism', 'status' => 'selected'],
            ['code' => 'VIL-KRM-02', 'name' => 'سیرچ', 'province' => $kerman, 'county' => $cMahan, 'lat' => 30.2039, 'lng' => 57.5514, 'pop' => 1850, 'wf' => 880, 'water' => 'moderate', 'ws' => 60, 'infra' => 68, 'ag' => 86, 'lv' => 72, 'fi' => 15, 'tr' => 70, 'mkt' => 72, 'soc' => 78, 'sector' => 'agriculture', 'status' => 'shortlisted'],
            ['code' => 'VIL-KHZ-01', 'name' => 'بستان', 'province' => $khuzestan, 'county' => $cDashtAzadegan, 'lat' => 31.7214, 'lng' => 47.9869, 'pop' => 3100, 'wf' => 1480, 'water' => 'abundant', 'ws' => 78, 'infra' => 66, 'ag' => 84, 'lv' => 70, 'fi' => 88, 'tr' => 45, 'mkt' => 74, 'soc' => 76, 'sector' => 'fisheries', 'status' => 'selected'],
            ['code' => 'VIL-KHZ-02', 'name' => 'هورالعظیم شرقی', 'province' => $khuzestan, 'county' => $cDashtAzadegan, 'lat' => 31.4900, 'lng' => 47.8500, 'pop' => 1600, 'wf' => 740, 'water' => 'scarce', 'ws' => 52, 'infra' => 54, 'ag' => 60, 'lv' => 82, 'fi' => 80, 'tr' => 50, 'mkt' => 62, 'soc' => 74, 'sector' => 'livestock', 'status' => 'shortlisted'],
            ['code' => 'VIL-EAZ-01', 'name' => 'کندوان', 'province' => $azerbaijan, 'county' => $cOsku, 'lat' => 37.7944, 'lng' => 46.2492, 'pop' => 1250, 'wf' => 610, 'water' => 'moderate', 'ws' => 74, 'infra' => 77, 'ag' => 72, 'lv' => 76, 'fi' => 10, 'tr' => 94, 'mkt' => 86, 'soc' => 89, 'sector' => 'tourism', 'status' => 'selected'],
            ['code' => 'VIL-EAZ-02', 'name' => 'زنوزق', 'province' => $azerbaijan, 'county' => $cMarand, 'lat' => 38.5919, 'lng' => 45.8442, 'pop' => 2100, 'wf' => 1020, 'water' => 'abundant', 'ws' => 82, 'infra' => 71, 'ag' => 89, 'lv' => 79, 'fi' => 12, 'tr' => 78, 'mkt' => 77, 'soc' => 84, 'sector' => 'agriculture', 'status' => 'selected'],
            ['code' => 'VIL-HRM-01', 'name' => 'بندر لافت', 'province' => $hormozgan, 'county' => $cQeshm, 'lat' => 26.8975, 'lng' => 55.7586, 'pop' => 2900, 'wf' => 1360, 'water' => 'critical', 'ws' => 38, 'infra' => 73, 'ag' => 35, 'lv' => 40, 'fi' => 92, 'tr' => 91, 'mkt' => 81, 'soc' => 87, 'sector' => 'fisheries', 'status' => 'selected'],
            ['code' => 'VIL-HRM-02', 'name' => 'سهیلی قشم', 'province' => $hormozgan, 'county' => $cQeshm, 'lat' => 26.8244, 'lng' => 55.7108, 'pop' => 1750, 'wf' => 830, 'water' => 'scarce', 'ws' => 45, 'infra' => 69, 'ag' => 42, 'lv' => 45, 'fi' => 87, 'tr' => 88, 'mkt' => 79, 'soc' => 85, 'sector' => 'tourism', 'status' => 'candidate'],
        ];

        $scoringService = app(VillageScoringService::class);
        $villages = [];
        foreach ($villagesInput as $vi) {
            $v = Village::create([
                'province_id' => $vi['province']->id,
                'county_id' => $vi['county']->id,
                'name' => $vi['name'],
                'code' => $vi['code'],
                'lat' => $vi['lat'],
                'lng' => $vi['lng'],
                'population' => $vi['pop'],
                'active_workforce' => $vi['wf'],
                'water_status' => $vi['water'],
                'water_score' => $vi['ws'],
                'infrastructure_score' => $vi['infra'],
                'agriculture_capacity' => $vi['ag'],
                'livestock_capacity' => $vi['lv'],
                'fisheries_capacity' => $vi['fi'],
                'tourism_capacity' => $vi['tr'],
                'market_access' => $vi['mkt'],
                'social_readiness' => $vi['soc'],
                'environmental_limits' => ['water_stress' => $vi['water'] === 'critical', 'protected_zone' => false],
                'primary_sector' => $vi['sector'],
                'selection_status' => $vi['status'],
                'data_source' => 'demo_field_survey_1405',
                'recorded_at' => now(),
                'recorded_by' => $users['holding_admin']->id,
                'classification' => 'public',
                'validation_status' => 'verified',
                'is_demo' => true,
            ]);
            $scoringService->recalculate($v, true);
            $villages[$vi['code']] = $v->fresh();
        }

        // Village Human Reviews
        VillageReview::create([
            'village_id' => $villages['VIL-GIL-01']->id,
            'user_id' => $users['provincial_rep_gilan']->id,
            'reviewer_role' => 'provincial_rep',
            'rating' => 92,
            'comment' => 'ظرفیت بی‌نظیر بوم‌گردی و مشارکت بالای تعاونی‌های محلی.',
            'recommendation' => 'approve',
            'is_demo' => true,
        ]);

        // 7. Realistic Projects across Companies & Lifecycle States
        $p1 = Project::create([
            'company_id' => $agriCompany->id,
            'village_id' => $villages['VIL-FRS-01']->id,
            'sector' => 'agriculture',
            'code' => 'PRJ-AGRI-1405-01',
            'title' => 'احداث مجتمع گلخانه هیدروپونیک و فرآوری گیاهان دارویی قلات',
            'objectives' => 'افزایش بهره‌وری آب، اشتغال پایدار ۴۵ نفر و صادرات محصول فرآوری‌شده',
            'budget_rial' => 4200000000,
            'spent_rial' => 2650000000,
            'start_date' => now()->subMonths(4)->toDateString(),
            'end_date' => now()->addMonths(8)->toDateString(),
            'manager_id' => $users['company_pm_agri']->id,
            'executor_id' => $users['executor_agri']->id,
            'supervisor_id' => $users['supervisor']->id,
            'status' => 'in_progress',
            'progress_pct' => 62.5,
            'requires_holding_approval' => false,
            'record_version' => 3,
            'classification' => 'internal',
            'data_source' => 'demo_company_proposal',
            'recorded_at' => now()->subMonths(4),
            'recorded_by' => $users['company_pm_agri']->id,
            'validation_status' => 'verified',
            'is_demo' => true,
        ]);

        $p2 = Project::create([
            'company_id' => $fisheriesCompany->id,
            'village_id' => $villages['VIL-GIL-02']->id,
            'sector' => 'fisheries',
            'code' => 'PRJ-FISH-1405-02',
            'title' => 'مزرعه پرورش ماهیان خاویاری و زنجیره سرد بندر کیاشهر',
            'objectives' => 'توسعه آبزی‌پروری پایدار با فناوری مدار بسته و اشتغال ۳۰ خانوار ساحلی',
            'budget_rial' => 7800000000,
            'spent_rial' => 7600000000,
            'start_date' => now()->subMonths(10)->toDateString(),
            'end_date' => now()->subDays(10)->toDateString(),
            'manager_id' => $users['company_pm_fish']->id,
            'executor_id' => $users['executor_fish']->id,
            'supervisor_id' => $users['supervisor']->id,
            'status' => 'completed',
            'progress_pct' => 100.0,
            'requires_holding_approval' => true,
            'record_version' => 6,
            'classification' => 'public',
            'data_source' => 'demo_company_proposal',
            'recorded_at' => now()->subMonths(10),
            'recorded_by' => $users['company_pm_fish']->id,
            'validation_status' => 'audited',
            'is_demo' => true,
        ]);

        $p3 = Project::create([
            'company_id' => $livestockCompany->id,
            'village_id' => $villages['VIL-FRS-02']->id,
            'sector' => 'livestock',
            'code' => 'PRJ-LIVE-1405-03',
            'title' => 'تعاونی لبنیات و اصلاح نژاد دام سبک دشت ارژن (طرح محرمانه فناوری)',
            'objectives' => 'ایجاد واحد جمع‌آوری شیر و پنیرسازی استاندارد با فرمولاسیون اختصاصی',
            'budget_rial' => 6500000000,
            'spent_rial' => 0,
            'start_date' => now()->addWeeks(2)->toDateString(),
            'end_date' => now()->addMonths(10)->toDateString(),
            'manager_id' => $users['company_ceo_live']->id,
            'supervisor_id' => $users['supervisor']->id,
            'status' => 'under_review',
            'progress_pct' => 0,
            'requires_holding_approval' => true,
            'record_version' => 2,
            'classification' => 'confidential',
            'data_source' => 'demo_company_proposal',
            'recorded_at' => now()->subDays(10),
            'recorded_by' => $users['company_ceo_live']->id,
            'validation_status' => 'verified',
            'is_demo' => true,
        ]);

        $p4 = Project::create([
            'company_id' => $tourismCompany->id,
            'village_id' => $villages['VIL-GIL-01']->id,
            'sector' => 'tourism',
            'code' => 'PRJ-TOUR-1405-04',
            'title' => 'شبکه اقامتگاه‌های بوم‌گردی و بازارچه صنایع‌دستی ماسوله',
            'objectives' => 'توانمندسازی خانوارهای میزبان و استانداردسازی خدمات گردشگری پایدار',
            'budget_rial' => 3100000000,
            'spent_rial' => 1100000000,
            'start_date' => now()->subMonths(2)->toDateString(),
            'end_date' => now()->addMonths(6)->toDateString(),
            'supervisor_id' => $users['supervisor']->id,
            'status' => 'paused',
            'progress_pct' => 35.0,
            'requires_holding_approval' => false,
            'record_version' => 4,
            'classification' => 'public',
            'data_source' => 'demo_company_proposal',
            'recorded_at' => now()->subMonths(2),
            'recorded_by' => $users['holding_exec']->id,
            'validation_status' => 'verified',
            'is_demo' => true,
        ]);

        $p5 = Project::create([
            'company_id' => $agriCompany->id,
            'village_id' => $villages['VIL-KHR-02']->id,
            'sector' => 'agriculture',
            'code' => 'PRJ-AGRI-1405-05',
            'title' => 'بسته‌بندی و سورتینگ مکانیزه آلو و زعفران خرو علیا',
            'objectives' => 'کاهش ضایعات پس از برداشت و برندسازی محصول روستایی',
            'budget_rial' => 2800000000,
            'spent_rial' => 0,
            'manager_id' => $users['company_pm_agri']->id,
            'executor_id' => $users['executor_agri']->id,
            'supervisor_id' => $users['supervisor']->id,
            'status' => 'draft',
            'progress_pct' => 0,
            'requires_holding_approval' => false,
            'record_version' => 1,
            'classification' => 'internal',
            'data_source' => 'demo_company_proposal',
            'recorded_at' => now()->subDays(2),
            'recorded_by' => $users['company_pm_agri']->id,
            'validation_status' => 'draft',
            'is_demo' => true,
        ]);

        // 8. User Role Assignments (ABAC Scopes)
        $assignments = [
            [$users['holding_admin'], $roles['holding_admin'], null, null, null, null],
            [$users['holding_exec'], $roles['holding_exec'], null, null, null, null],
            [$users['company_ceo_agri'], $roles['company_ceo'], $agriCompany->id, null, null, null],
            [$users['company_ceo_live'], $roles['company_ceo'], $livestockCompany->id, null, null, null],
            [$users['company_pm_agri'], $roles['company_pm'], $agriCompany->id, null, null, null],
            [$users['company_pm_fish'], $roles['company_pm'], $fisheriesCompany->id, null, null, null],
            [$users['provincial_rep_gilan'], $roles['provincial_rep'], null, $gilan->id, null, null],
            [$users['provincial_rep_fars'], $roles['provincial_rep'], null, $fars->id, null, null],
            [$users['village_lead'], $roles['village_lead'], null, $gilan->id, $villages['VIL-GIL-01']->id, null],
            [$users['executor_agri'], $roles['executor'], $agriCompany->id, null, null, $p1->id],
            [$users['executor_fish'], $roles['executor'], $fisheriesCompany->id, null, null, $p2->id],
            [$users['supervisor'], $roles['supervisor'], null, null, null, $p1->id],
            [$users['supervisor'], $roles['supervisor'], null, null, null, $p2->id],
            [$users['supervisor'], $roles['supervisor'], null, null, null, $p3->id],
            [$users['supervisor'], $roles['supervisor'], null, null, null, $p4->id],
            [$users['supervisor'], $roles['supervisor'], null, null, null, $p5->id],
            [$users['evaluator'], $roles['evaluator'], null, null, null, null],
            [$users['support_agent'], $roles['support_agent'], null, null, null, null],
        ];
        foreach ($assignments as [$u, $r, $compId, $provId, $vilId, $projId]) {
            UserRoleAssignment::create([
                'user_id' => $u->id,
                'role_id' => $r->id,
                'company_id' => $compId,
                'province_id' => $provId,
                'village_id' => $vilId,
                'project_id' => $projId,
                'is_active' => true,
                'is_demo' => true,
            ]);
        }

        // 9. Milestones, Reports, Discrepancies, AI Evaluation, Status History
        $m1 = ProjectMilestone::create([
            'project_id' => $p1->id,
            'title' => 'آماده‌سازی سازه گلخانه و سیستم آبیاری قطره‌ای',
            'weight_pct' => 50,
            'target_date' => now()->subMonth()->toDateString(),
            'completed_at' => now()->subWeeks(3),
            'status' => 'completed',
            'progress_pct' => 100,
            'is_demo' => true,
        ]);
        ProjectMilestone::create([
            'project_id' => $p1->id,
            'title' => 'نصب خط اسانس‌گیری و راه‌اندازی زنجیره فروش',
            'weight_pct' => 50,
            'target_date' => now()->addMonths(3)->toDateString(),
            'status' => 'in_progress',
            'progress_pct' => 25,
            'is_demo' => true,
        ]);

        $r1 = ProjectReport::create([
            'project_id' => $p1->id,
            'milestone_id' => $m1->id,
            'submitted_by' => $users['executor_agri']->id,
            'report_type' => 'milestone',
            'summary' => 'سازه گلخانه ۲۴۰۰ متری نصب و شبکه آبیاری قطره‌ای با موفقیت تست شد.',
            'physical_progress' => 62.5,
            'financial_spent' => 2650000000,
            'gps_lat' => 29.7991,
            'gps_lng' => 52.3269,
            'inspection_status' => 'approved',
            'inspector_id' => $users['supervisor']->id,
            'inspector_notes' => 'بازدید میدانی انجام و تطابق فنی تأیید شد.',
            'inspected_at' => now()->subDays(5),
            'client_uuid' => 'demo-report-0001',
            'recorded_at' => now()->subDays(6),
            'is_demo' => true,
        ]);

        ProjectDiscrepancy::create([
            'project_id' => $p4->id,
            'reported_by' => $users['supervisor']->id,
            'assignee_id' => $users['holding_exec']->id,
            'severity' => 'medium',
            'title' => 'نیاز به بازنگری نقشه ایمنی سازه سنتی اقامتگاه',
            'description' => 'در بازدید فصلی، تقویت مهاربندی چوبی واحد شماره ۳ پیش از ادامه کار الزامی تشخیص داده شد.',
            'status' => 'open',
            'due_date' => now()->addDays(10)->toDateString(),
            'is_demo' => true,
        ]);

        ProjectAiEvaluation::create([
            'project_id' => $p1->id,
            'version' => 1,
            'score' => 84.5,
            'confidence' => 0.86,
            'suitability_breakdown' => ['sector_capacity' => 82, 'water_compatibility' => 68, 'infrastructure' => 76],
            'strengths' => ['هم‌خوانی بالا با ظرفیت کشاورزی قلات', 'دسترسی مناسب به بازار شیراز'],
            'weaknesses' => ['نیاز به مدیریت مصرف آب در تابستان'],
            'risks' => ['نوسان قیمت تجهیزات گرمایشی'],
            'recommendations' => ['استفاده از سیستم بازچرخانی آب هیدروپونیک'],
            'sources' => [['type' => 'village_dossier', 'id' => $villages['VIL-FRS-01']->id, 'title' => 'شناسنامه روستای قلات']],
            'uncertainty_warning' => 'داده آزمایشی (Demo) — تصمیم نهایی با ناظر و مدیر است.',
            'requested_by' => $users['company_pm_agri']->id,
            'is_demo' => true,
        ]);

        ProjectStatusHistory::create([
            'project_id' => $p1->id,
            'from_status' => 'approved',
            'to_status' => 'in_progress',
            'action' => 'start',
            'actor_id' => $users['company_pm_agri']->id,
            'reason' => 'شروع عملیات اجرایی فاز اول',
            'created_at' => now()->subMonths(4),
        ]);

        // 10. Effectiveness Baseline & Evaluation
        EffectivenessBaseline::create([
            'project_id' => $p2->id,
            'baseline_income_rial' => 120000000,
            'baseline_jobs' => 8,
            'baseline_output_qty' => 2.5,
            'output_unit' => 'ton_per_year',
            'baseline_notes' => 'میانگین درآمد سالانه خانوارهای صیاد پیش از طرح',
            'recorded_by' => $users['evaluator']->id,
            'recorded_at' => now()->subMonths(10),
            'is_demo' => true,
        ]);

        EffectivenessEvaluation::create([
            'project_id' => $p2->id,
            'outputs_summary' => 'تولید ۱۸ تن ماهی خاویاری و راه‌اندازی سردخانه ۵۰ تنی تعاونی',
            'income_before' => 120000000,
            'income_after' => 285000000,
            'jobs_created' => 32,
            'continuity_months' => 9,
            'continuity_score' => 88.0,
            'external_dependency_pct' => 18.0,
            'stakeholder_feedback_score' => 91.5,
            'self_reliance_verdict' => 'self_reliant',
            'evaluated_by' => $users['evaluator']->id,
            'evaluated_at' => now()->subDays(3),
            'notes' => 'تعاونی محلی پس از ۹ ماه به نقطه سر‌به‌سر و فروش مستقل رسیده است.',
            'is_demo' => true,
        ]);

        // 11. Tickets, Notifications & Public Feedback
        $ticket = Ticket::create([
            'ticket_code' => 'TKT-1405-0001',
            'created_by' => $users['executor_agri']->id,
            'company_id' => $agriCompany->id,
            'province_id' => $fars->id,
            'project_id' => $p1->id,
            'assignee_id' => $users['support_agent']->id,
            'category' => 'field',
            'priority' => 'normal',
            'subject' => 'همگام‌سازی تصاویر میدانی در منطقه با پوشش ضعیف اینترنت',
            'description' => 'درخواست بررسی صف ارسال آفلاین گزارش روزانه فاز دوم.',
            'status' => 'assigned',
            'sla_deadline' => now()->addHours(48),
            'is_demo' => true,
        ]);

        TicketMessage::create([
            'ticket_id' => $ticket->id,
            'sender_id' => $users['support_agent']->id,
            'body' => 'موضوع بررسی شد؛ اپلیکیشن به‌صورت خودکار پس از اتصال مجدد صف Outbox را ارسال می‌کند.',
            'is_demo' => true,
        ]);

        NotificationItem::create([
            'user_id' => $users['support_agent']->id,
            'assignee_id' => $users['support_agent']->id,
            'type' => 'ticket_assigned',
            'title' => 'تیکت جدید ارجاع شد: TKT-1405-0001',
            'body' => $ticket->subject,
            'entity_type' => 'ticket',
            'entity_id' => (string) $ticket->id,
            'sla_deadline' => $ticket->sla_deadline,
            'status' => 'unread',
            'is_demo' => true,
        ]);

        PublicFeedback::create([
            'tracking_code' => 'HR-1405-1001',
            'village_id' => $villages['VIL-GIL-02']->id,
            'project_id' => $p2->id,
            'category' => 'appreciation',
            'message' => 'راه‌اندازی سردخانه بندر کیاشهر باعث رونق اشتغال جوانان بومی شده است.',
            'status' => 'answered',
            'assigned_company_id' => $fisheriesCompany->id,
            'public_response' => 'از همراهی اهالی محترم بندر کیاشهر سپاسگزاریم. فاز توسعه فرآوری در دستور کار است.',
            'internal_notes' => 'یادداشت داخلی محرمانه پشتیبانی: بدون مشکل',
            'ai_analysis_json' => ['sentiment' => 'positive', 'urgency' => 'normal', 'suggested_sector' => 'fisheries'],
            'is_demo' => true,
        ]);

        // 11.5 Internal Messages & Announcements
        InternalMessage::create([
            'sender_id' => $users['holding_exec']->id,
            'recipient_id' => null,
            'target_role' => 'village_lead',
            'subject' => 'ابلاغیه پایش میدانی زمستانه کمربسته‌های روستا',
            'body' => 'تمامی کمربسته‌ها و راهبران روستا موظفند گزارش آمادگی زیرساخت و نظر اهالی را تا پایان هفته در پرونده روستا ثبت نمایند.',
            'priority' => 'high',
            'is_broadcast' => true,
            'is_demo' => true,
        ]);

        InternalMessage::create([
            'sender_id' => $users['village_lead']->id,
            'recipient_id' => $users['supervisor']->id,
            'village_id' => $villages['VIL-GIL-01']->id,
            'subject' => 'هماهنگی بازدید میدانی اقامتگاه‌های بوم‌گردی ماسوله',
            'body' => 'پرونده بوم‌گردی ماسوله بررسی شد و آمادگی تعاونی محلی کامل است. لطفاً زمان بازدید ناظر را هماهنگ فرمایید.',
            'priority' => 'normal',
            'is_broadcast' => false,
            'is_demo' => true,
        ]);

        InternalMessage::create([
            'sender_id' => $users['supervisor']->id,
            'recipient_id' => $users['company_pm_agri']->id,
            'project_id' => $p1->id,
            'subject' => 'پیگیری رفع مغایرت پروژه قلات',
            'body' => 'لطفاً مستندات کالیبراسیون سیستم آبیاری قطره‌ای در گزارش فاز دوم بارگذاری شود.',
            'priority' => 'urgent',
            'is_broadcast' => false,
            'is_demo' => true,
        ]);

        // 12. Initial Hash-Chained Audit Log entry
        AuditLogger::log('system.seeded', $users['holding_admin']->id, 'system', 'demo', [
            'is_demo' => true,
            'villages' => count($villages),
            'organizations' => 5,
        ]);
    }
}
