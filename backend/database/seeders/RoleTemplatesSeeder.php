<?php

namespace Database\Seeders;

use App\Modules\IAM\Models\Permission;
use App\Modules\IAM\Models\Role;
use Illuminate\Database\Seeder;

class RoleTemplatesSeeder extends Seeder
{
    public function run(): void
    {
        $perms = Permission::pluck('id', 'name');

        $templates = [
            'finance_deputy' => [
                'display_name' => 'معاون مالی هلدینگ / شرکت',
                'description' => 'نظارت بر بودجه، هزینه‌کرد و تایید مالی طرح‌ها',
                'permissions' => ['villages.view', 'projects.view', 'projects.approve', 'projects.view_financials', 'effectiveness.evaluate'],
            ],
            'planning_deputy' => [
                'display_name' => 'معاون طرح و برنامه',
                'description' => 'بررسی امکان‌سنجی، اولویت‌بندی روستاها و تصویب فنی طرح‌ها',
                'permissions' => ['villages.view', 'villages.score', 'projects.view', 'projects.create', 'projects.approve', 'effectiveness.evaluate'],
            ],
            'provincial_manager' => [
                'display_name' => 'مدیر استانی طرح',
                'description' => 'راهبری عملیات و هماهنگی نماینده‌های شهرستان‌ها و کمربسته‌های استان',
                'permissions' => ['villages.view', 'villages.manage', 'projects.view', 'projects.approve', 'reports.inspect', 'support.manage'],
            ],
            'public_user' => [
                'display_name' => 'کاربر عادی / شهروند',
                'description' => 'دسترسی محدود به مشاهده اطلاعات عمومی، ثبت پیشنهاد، تیکت پشتیبانی و پیگیری وضعیت',
                'permissions' => ['villages.view', 'projects.view'],
            ],
        ];

        foreach ($templates as $name => $spec) {
            $role = Role::firstOrCreate(
                ['name' => $name],
                [
                    'display_name' => $spec['display_name'],
                    'description' => $spec['description'],
                    'is_system' => true,
                ]
            );
            $permIds = collect($spec['permissions'])
                ->map(fn ($p) => $perms[$p] ?? null)
                ->filter()
                ->values()
                ->all();
            if (! empty($permIds)) {
                $role->permissions()->syncWithoutDetaching($permIds);
            }
        }
    }
}
