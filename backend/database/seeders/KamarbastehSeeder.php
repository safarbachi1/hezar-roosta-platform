<?php

namespace Database\Seeders;

use App\Models\User;
use App\Modules\IAM\Models\Role;
use App\Modules\IAM\Models\UserRoleAssignment;
use App\Modules\Villages\Models\Village;
use App\Modules\Villages\Models\VillageElement;
use App\Modules\Villages\Models\VillageProfile;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class KamarbastehSeeder extends Seeder
{
    public function run(): void
    {
        $role = Role::query()->where('name', 'village_lead')->first();
        if (! $role) {
            return;
        }

        $admin = User::query()->where('email', 'admin@hezarroosta.ir')->first();

        // Dedicated Demo Kamarbastehs mapped per village (2 distinct Kamarbastehs per province)
        $assignments = [
            // گیلان
            'ماسوله' => [
                'email' => 'lead.masouleh@hezarroosta.ir',
                'name' => 'محمد تقی‌پور (کمربسته فومن - ماسوله)',
                'phone' => '09111110001',
            ],
            'بندر کیاشهر' => [
                'email' => 'kamar.gilan2@hezarroosta.ir',
                'name' => 'سعید رمضانی (کمربسته آستانه اشرفیه)',
                'phone' => '09111110002',
            ],
            // فارس
            'قلات' => [
                'email' => 'kamar.fars1@hezarroosta.ir',
                'name' => 'مهرداد کاظمی (کمربسته شیراز - قلات)',
                'phone' => '09171110001',
            ],
            'دشت ارژن' => [
                'email' => 'kamar.fars2@hezarroosta.ir',
                'name' => 'فرشته شریفی (کمربسته شیراز - دشت ارژن)',
                'phone' => '09171110002',
            ],
            // خراسان رضوی
            'کنگ' => [
                'email' => 'kamar.khr1@hezarroosta.ir',
                'name' => 'مهدی نیشابوری (کمربسته نیشابور - کنگ)',
                'phone' => '09151110001',
            ],
            'خرو علیا' => [
                'email' => 'kamar.khr2@hezarroosta.ir',
                'name' => 'الهام حسینی (کمربسته نیشابور - خرو علیا)',
                'phone' => '09151110002',
            ],
            // کرمان
            'میمند' => [
                'email' => 'kamar.kerman1@hezarroosta.ir',
                'name' => 'رضا شهربابکی (کمربسته شهربابک - میمند)',
                'phone' => '09131110001',
            ],
            'سیرچ' => [
                'email' => 'kamar.kerman2@hezarroosta.ir',
                'name' => 'سمیرا جلالی (کمربسته کرمان - سیرچ)',
                'phone' => '09131110002',
            ],
            // خوزستان
            'بستان' => [
                'email' => 'kamar.khuz1@hezarroosta.ir',
                'name' => 'حسین دشت‌آزادگانی (کمربسته دشت آزادگان)',
                'phone' => '09161110001',
            ],
            'هورالعظیم شرقی' => [
                'email' => 'kamar.khuz2@hezarroosta.ir',
                'name' => 'نرگس موسوی (کمربسته هورالعظیم شرقی)',
                'phone' => '09161110002',
            ],
            // آذربایجان شرقی
            'کندوان' => [
                'email' => 'kamar.eazar1@hezarroosta.ir',
                'name' => 'بهزاد تبریزی (کمربسته اسکو - کندوان)',
                'phone' => '09141110001',
            ],
            'زنوزق' => [
                'email' => 'kamar.eazar2@hezarroosta.ir',
                'name' => 'آرزو رحیمی (کمربسته مرند - زنوزق)',
                'phone' => '09141110002',
            ],
            // هرمزگان
            'بندر لافت' => [
                'email' => 'kamar.hormoz1@hezarroosta.ir',
                'name' => 'یوسف قشمی (کمربسته قشم - بندر لافت)',
                'phone' => '09172220001',
            ],
            'سهیلی قشم' => [
                'email' => 'kamar.hormoz2@hezarroosta.ir',
                'name' => 'مریم ساحلی (کمربسته قشم - سهیلی)',
                'phone' => '09172220002',
            ],
        ];

        $demoPasswordHash = Hash::make('Demo@1405!');

        $villages = Village::query()->get();
        foreach ($villages as $village) {
            $meta = $assignments[$village->name] ?? null;
            if (! $meta) {
                continue;
            }

            $user = User::query()->where('email', $meta['email'])->first();
            if (! $user) {
                $user = User::query()->create([
                    'name' => $meta['name'],
                    'email' => $meta['email'],
                    'username' => str_replace(['@', '.'], '_', explode('@', $meta['email'])[0]),
                    'phone' => $meta['phone'],
                    'password' => $demoPasswordHash,
                    'is_active' => true,
                    'mfa_enabled' => false,
                ]);
            } else {
                $user->update([
                    'name' => $meta['name'],
                    'phone' => $user->phone ?: $meta['phone'],
                    'is_active' => true,
                ]);
            }

            // Ensure ABAC role assignment scoped to this province & village
            UserRoleAssignment::query()->firstOrCreate(
                [
                    'user_id' => $user->id,
                    'role_id' => $role->id,
                    'province_id' => $village->province_id,
                    'village_id' => $village->id,
                ],
                [
                    'is_active' => true,
                    'is_demo' => true,
                    'delegation_reason' => "انتساب کمربسته منطقه برای روستای {$village->name} (Demo)",
                    'delegated_by' => $admin?->id,
                ]
            );

            // Reassign village from fallback admin to its dedicated regional Kamarbasteh
            $village->update(['assigned_kamarbasteh_id' => $user->id]);

            if ($admin) {
                VillageProfile::query()
                    ->where('village_id', $village->id)
                    ->where('filled_by', $admin->id)
                    ->update(['filled_by' => $user->id]);

                VillageElement::query()
                    ->where('village_id', $village->id)
                    ->where('introduced_by', $admin->id)
                    ->update(['introduced_by' => $user->id]);
            }
        }
    }
}
