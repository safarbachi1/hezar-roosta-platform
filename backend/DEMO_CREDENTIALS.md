# Demo Credentials — سامانه طرح هزار روستا (`is_demo = true`)

> **هشدار:** تمام حساب‌های زیر صرفاً جهت آزمایش و نمایش (`Demo`) ایجاد شده‌اند و نباید در محیط Production بدون تغییر رمز و چرخش کلیدها استفاده شوند.
> برای نقش‌های حساس دارای MFA (`holding_admin`, `holding_exec`, `company_ceo`, `supervisor`)، می‌توانید هنگام ورود از `POST /api/v1/auth/mfa/verify` با کد OTP لاگ‌شده در `storage/logs/laravel.log` یا کد ۶ رقمی TOTP بر اساس Secret نمونه استفاده کنید.

| نقش (`role`) | ایمیل | نام کاربری | رمز عبور آزمایشی | محدوده ABAC | MFA |
|---|---|---|---|---|---|
| `holding_admin` | `admin@hezarroosta.ir` | `holding_admin` | `Demo@Admin1405!` | کل هلدینگ | فعال (TOTP/Log) |
| `holding_exec` | `exec@hezarroosta.ir` | `holding_exec` | `Demo@Exec1405!` | کل هلدینگ | فعال (TOTP/Log) |
| `company_ceo` (کشاورزی) | `ceo.agri@hezarroosta.ir` | `ceo_agri` | `Demo@CeoAgri1405!` | شرکت کشت و صنعت مردمی | فعال (TOTP/Log) |
| `company_ceo` (دامپروری) | `ceo.livestock@hezarroosta.ir` | `ceo_live` | `Demo@CeoLive1405!` | شرکت دامپروری پایدار روستا | فعال (TOTP/Log) |
| `company_pm` (کشاورزی) | `pm.agri@hezarroosta.ir` | `pm_agri` | `Demo@PmAgri1405!` | شرکت کشت و صنعت مردمی | غیرفعال |
| `company_pm` (شیلات) | `pm.fish@hezarroosta.ir` | `pm_fish` | `Demo@PmFish1405!` | شرکت آبزیان اقتصاد مردمی | غیرفعال |
| `provincial_rep` (گیلان) | `rep.gilan@hezarroosta.ir` | `rep_gilan` | `Demo@RepGilan1405!` | استان گیلان | غیرفعال |
| `provincial_rep` (فارس) | `rep.fars@hezarroosta.ir` | `rep_fars` | `Demo@RepFars1405!` | استان فارس | غیرفعال |
| `village_lead` (ماسوله) | `lead.masouleh@hezarroosta.ir` | `lead_masouleh` | `Demo@Lead1405!` | روستای ماسوله | غیرفعال |
| `executor` (کشاورزی) | `executor.agri@hezarroosta.ir` | `executor_agri` | `Demo@ExecAgri1405!` | پروژه قلات (`PRJ-AGRI-1405-01`) | غیرفعال |
| `executor` (شیلات) | `executor.fish@hezarroosta.ir` | `executor_fish` | `Demo@ExecFish1405!` | پروژه کیاشهر (`PRJ-FISH-1405-02`) | غیرفعال |
| `supervisor` | `supervisor.north@hezarroosta.ir` | `supervisor_north` | `Demo@Super1405!` | ناظر پروژه‌های تخصیص‌یافته | فعال (TOTP/Log) |
| `evaluator` | `evaluator@hezarroosta.ir` | `evaluator` | `Demo@Eval1405!` | کل هلدینگ (ارزیابی اثربخشی) | غیرفعال |
| `support_agent` | `support@hezarroosta.ir` | `support_agent` | `Demo@Support1405!` | مرکز پشتیبانی و SLA | غیرفعال |
