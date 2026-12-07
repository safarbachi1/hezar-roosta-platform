# راهنمای مدیر سامانه و راهبری فنی (System Administrator Guide)

**شناسه سند:** `DOC-11`  
**نسخه:** ۱.۰  
**نقش‌های مخاطب:** مدیر کل سامانه هلدینگ (`holding_admin`)، مدیر ارشد هلدینگ (`holding_exec`)، ناظر ارشد و تیم عملیات زیرساخت (SRE/SecOps)  
**استاندارد مرجع:** OWASP ASVS 5.0 (V6/V7/V8/V16)، سیاست‌های حاکمیتی `AGENTS.md`

---

## ۱. مدیریت هویت، نقش‌ها و محدوده دسترسی (`IAM` — RBAC + ABAC)

در سامانه طرح هزار روستا، مجوز کاربر ترکیبی از **نقش (RBAC)** و **محدوده داده (ABAC)** است که در سمت سرور (`App\Support\AbacScope`) روی تمام کوئری‌ها و سیاست‌ها اعمال می‌شود.

### ۱.۱. نقش‌های رسمی پیاده‌سازی‌شده در هسته سامانه
مطابق `DatabaseSeeder.php` و `DEMO_CREDENTIALS.md`، سامانه دارای ۱۰ نقش احراز هویت‌شده و ۱ دسترسی عمومی است:

| کد نقش (`role`) | عنوان فارسی | نیاز به MFA | محدوده ABAC و سطح دسترسی |
|---|---|---|---|
| `holding_admin` | مدیر کل سامانه هلدینگ | **اجباری** | کل هلدینگ؛ تنها نقش مجاز برای ایجاد/ویرایش نقش، تنظیمات کلان و مدیریت کامل کاربران |
| `holding_exec` | مدیر اجرایی / هیئت‌مدیره هلدینگ | **اجباری** | کل هلدینگ؛ تصویب طرح‌های بالای سقف بودجه (OD-02)، مشاهده ممیزی و تنظیم وزن شاخص‌ها |
| `company_ceo` | مدیرعامل شرکت تابعه | **اجباری** | محدود به `company_id` خود؛ ایجاد کاربر و انتساب نقش‌های درون‌شرکتی (غیرهلدینگ) |
| `company_pm` | مدیر پروژه شرکت تابعه | اختیاری | محدود به `company_id` و پروژه‌های محوله (`project_id`) |
| `provincial_rep` | نماینده استانی | توصیه‌شده | محدود به `province_id`؛ مدیریت پرونده و ثبت نظرات کارشناسی روستاهای استان |
| `village_lead` | راهبر / دهیار روستا | اختیاری | محدود به `village_id`؛ مشاهده وضعیت روستا و ثبت نظر/گزارش محلی |
| `executor` | مجری میدانی پروژه | اختیاری | محدود به `project_id`؛ ثبت پیشرفت و شواهد (فاقد دسترسی تأیید گزارش خود — SoD) |
| `supervisor` | ناظر فنی و کیفیت (QA) | **اجباری** | محدود به پروژه‌ها/حوزه نظارت؛ بازرسی مستقل گزارش‌ها، ثبت مغایرت و حل تعارض Sync |
| `evaluator` | ارزیاب اثربخشی و پایداری | اختیاری | کل یا پروژه‌های ارجاعی؛ ثبت خط مبنا و ارزیابی خوداتکایی |
| `support_agent` | کارشناس پشتیبانی و پاسخ‌گویی | اختیاری | مدیریت تیکت‌ها، ارجاع بازخوردهای مردمی و پایش SLA |
| `public_user` | شهروند / کاربر عمومی | بدون ورود | فقط مسیر `/api/v1/public/*` با Allowlist صریح بدون داده مالی یا PII |

### ۱.۲. مدیریت سازمان‌ها، استان‌ها و نقش‌ها از طریق API
- **مشاهده شرکت‌های تابعه و هلدینگ:** `GET /api/v1/iam/organizations`
- **مشاهده استان‌ها و شهرستان‌ها:** `GET /api/v1/iam/provinces`
- **مشاهده فهرست نقش‌ها و مجوزها:** `GET /api/v1/iam/roles` (مجاز برای `holding_admin`, `holding_exec`, `company_ceo`)
- **ایجاد نقش سفارشی جدید:** `POST /api/v1/iam/roles` (صرفاً `holding_admin`)
- **ویرایش مجوزهای نقش:** `PUT /api/v1/iam/roles/{id}` (صرفاً `holding_admin`)

### ۱.۳. ایجاد کاربر و تخصیص محدوده ABAC
- **ایجاد حساب کاربری:** `POST /api/v1/iam/users` (مجاز برای `holding_admin` و `company_ceo`) با فیلدهای `name`, `username`, `email`, `phone`, `password` (حداقل ۸ کاراکتر، هش‌شده با مکانیزم Laravel Hash) و `mfa_enabled`.
- **تخصیص نقش و محدوده (`ABAC Scope`):** `PUT /api/v1/iam/users/{id}/assignments`

```json
{
  "assignments": [
    {
      "role": "company_pm",
      "company_id": 2,
      "province_id": 2,
      "village_id": null,
      "project_id": 1,
      "delegation_reason": "تخصیص مدیر پروژه کشاورزی استان فارس",
      "valid_from": "2026-04-01T00:00:00Z",
      "valid_until": "2027-03-20T23:59:59Z"
    }
  ]
}
```

> [!WARNING]
> **کنترل امنیتی انتساب (`IamController::updateAssignments`):** مدیرعامل شرکت (`company_ceo`) به‌هیچ‌وجه مجاز به اعطای نقش‌های `holding_admin` یا `holding_exec` و همچنین انتساب کاربر خارج از `company_id` متبوع خود نیست. تلاش خارج از محدوده، کد `403 FORBIDDEN_SCOPE` برگردانده و در `audit_logs` ثبت می‌شود.

---

## ۲. مدیریت تفویض اختیار زمان‌دار (Delegation) و لغو دسترسی

### ۲.۱. ثبت تفویض اختیار موقت
در هر انتساب نقش (`UserRoleAssignment`)، مدیر مجاز می‌تواند پارامترهای زیر را تنظیم کند:
- `delegated_by`: شناسه کاربر تفویض‌کننده (به‌صورت پیش‌فرض شناسه مدیر جاری ثبت می‌شود)
- `delegation_reason`: علت تفویض اختیار (مثلاً مرخصی ناظر یا جایگزینی موقت مدیرعامل)
- `valid_from` و `valid_until`: بازه زمانی اعتبار تفویض اختیار

پس از انقضای `valid_until`، انتساب دیگر در `AbacScope` معتبر محسوب نمی‌شود. برای لغو پیش از موعد، کافی است `PUT /api/v1/iam/users/{id}/assignments` با آرایه انتساب‌های جدید فراخوانی شود (انتساب‌های فعال قبلی به‌صورت خودکار `is_active = false` می‌شوند).

### ۲.۲. پروتکل جدایی یا تعلیق کارمند (Offboarding)
۱. غیرفعال‌سازی حساب کاربری (`is_active = false`) و لغو انتساب‌های فعال.  
۲. ابطال تمام توکن‌های فعال Sanctum (وب و اپلیکیشن اندروید) به‌صورت فوری.  
۳. بررسی آخرین رخدادهای کاربر در `GET /api/v1/iam/audit-logs` جهت اطمینان از نبود عملیات مشکوک پیش از قطع دسترسی.

---

## ۳. مدیریت احراز هویت دومرحله‌ای (MFA) و تنظیمات حاکمیتی

### ۳.۱. پیکربندی MFA (`backend/config/hezar_roosta.php`)
نقش‌های اجباری MFA از طریق متغیر `MFA_REQUIRED_ROLES` کنترل می‌شوند:
- **پیش‌فرض:** `holding_admin,holding_exec,company_ceo,supervisor`
- **درایور صدور کد (`MFA_OTP_DRIVER`):**
  - `log` (پیش‌فرض Staging/Dev مطابق `OD-06`): کد ۶ رقمی یک‌بارمصرف در فایل لاگ با عنوان `[MFA_OTP] Challenge issued` و با مهلت `10` دقیقه ثبت می‌شود.
  - `totp`: تایید بر اساس `mfa_secret` کاربر (سازگار با Google Authenticator / Microsoft Authenticator) هم به‌صورت inline (`mfa_code` در `/auth/login`) و هم از طریق `POST /api/v1/auth/mfa/verify`.
- **محدودیت امنیتی:** پس از `5` تلاش ناموفق روی یک `challenge_token`، چالش با کد `429 MFA_TOO_MANY_ATTEMPTS` مسدود می‌شود. همچنین مسیرهای `/api/v1/auth/login` و `/api/v1/auth/mfa/verify` دارای Rate Limit در Laravel و Nginx (`burst=5` و `burst=3`) هستند.

### ۳.۲. تنظیم آستانه تصویب بودجه هلدینگ (`OD-02`)
آستانه بودجه‌ای که پس از عبور از آن، تصویب طرح علاوه بر مدیرعامل شرکت نیازمند تصویب نهایی هلدینگ است، با متغیر زیر تنظیم می‌شود:
- در Backend (`backend/.env`): `GOVERNANCE_HOLDING_BUDGET_THRESHOLD_RIAL=5000000000` (۵ میلیارد ریال)
- در AI Service (`ai-service/.env`): `AI_HOLDING_BUDGET_THRESHOLD_IRR=5000000000`

---

## ۴. مدیریت شاخص‌های امتیازدهی انتخاب ۱۰۰۰ روستا (`OD-01`)

مدیر کل یا مدیر اجرایی هلدینگ می‌تواند بدون تغییر کد، وزن و فرمول امتیازدهی روستاها را ویرایش و تمام روستاها را بازمحاسبه کند.

- **مشاهده معیارهای فعلی:** `GET /api/v1/villages/scoring-criteria`
- **ویرایش و بازمحاسبه گروهی:** `PUT /api/v1/villages/scoring-criteria` (فقط `holding_admin` و `holding_exec`)
- **بازمحاسبه تک‌روستا:** `POST /api/v1/villages/{id}/recalculate-score`

### جدول معیارهای پیش‌فرض پیاده‌سازی‌شده (`DatabaseSeeder.php`)

| کلید (`key`) | عنوان شاخص | وزن پیش‌فرض (`weight_pct`) | نوع فرمول (`formula_type`) | پارامترها (`formula_params`) |
|---|---|---|---|---|
| `population_workforce` | جمعیت و نیروی کار فعال | `15` | `linear` | `{"target_population": 2500}` |
| `water_soil` | منابع آب و خاک | `20` | `threshold` | `{"critical_penalty": 15}` |
| `sector_capacity` | ظرفیت تخصصی (بیشینه ۴ بخش) | `25` | `max_sector` | `{}` |
| `infrastructure` | زیرساخت و دسترسی | `15` | `linear` | `{}` |
| `market_access` | دسترسی به بازار و زنجیره فروش | `15` | `linear` | `{}` |
| `social_readiness` | آمادگی اجتماعی و راهبر محلی | `10` | `linear` | `{}` |

هنگام ارسال `PUT /api/v1/villages/scoring-criteria` با پارامتر `"recalculate_all": true`، موتور `VillageScoringService` امتیاز ترکیبی (`composite_score` از ۰ تا ۱۰۰) تمام روستاها را با نرمال‌سازی مجموع اوزان به‌روزرسانی کرده و رویداد `scoring_criteria.updated` را در Audit Log ثبت می‌کند.

---

## ۵. مدیریت مرز امنیتی سرویس هوش مصنوعی (`AI Boundary` — OD-04)

سرویس `ai-service` با معماری **Provider-Agnostic** و **Zero-External-Leakage** طراحی شده است:

1. **ایزوله‌سازی شبکه و احراز هویت داخلی:** دسترسی مستقیم اینترنت به `/ai/v1/` در Nginx مسدود (`403`) است. ارتباط صرفاً از `backend` روی شبکه داخلی `app_net` و با هدر `AI_INTERNAL_TOKEN` انجام می‌شود.
2. **لایه مدل زبانی (`ai-service/.env`):**
   - `AI_EXTERNAL_LLM_ENABLED=false` (پیش‌فرض ایمن؛ استفاده از موتور محلی Hybrid BM25 + TF-IDF و تحلیل‌گرهای بومی بدون ارسال هیچ داده‌ای به خارج از سرور).
   - در صورت نیاز به اتصال به مدل بومی (`vLLM`/`Ollama`) یا API تاییدشده در Production، مقدار `AI_LLM_PROVIDER` (`infra/.env`) و `AI_EXTERNAL_LLM_ENDPOINT` تنظیم می‌شود.
3. **پالایش اجباری پیش از مرز خارجی (`app/security/`):**
   - **Pre-Retrieval RBAC/ABAC Filter (`rbac_filter.py`):** اسناد پیش از Tokenization بر اساس سقف طبقه‌بندی نقش و Scope فیلتر می‌شوند.
   - **Prompt Guard (`prompt_guard.py`):** حملات تزریق دستور (فارسی/انگلیسی)، استخراج پرامپت سیستم و دور زدن کاراکترهای Zero-Width مسدود می‌شوند.
   - **PII & Financial Anonymizer (`anonymizer.py`):** کد ملی، شماره تلفن/موبایل، ایمیل، شبا (IBAN)، شماره کارت و شناسه‌های قراردادی پیش از عبور از مرز مدل زبانی ماسک می‌شوند.

---

## ۶. راستی‌آزمایی یکپارچگی لاگ ممیزی (`Audit Log Hash-Chaining`)

تمام رخدادهای حساس (`auth.login`, `auth.login_failed`, `scope.denied`, `sod.violation`, `role.assigned`, `project.transition`, `scoring_criteria.updated`, `sync.conflict_resolved`) در جدول `audit_logs` ثبت می‌شوند. هر رکورد شامل `prev_hash` و `row_hash` (SHA-256 روی JSON مرتب‌شده با `ksort`) از `GENESIS_HASH` (۶۴ صفر) است.

### روش بررسی صحت زنجیره توسط مدیر هلدینگ
فراخوانی Endpoint زیر (مجاز فقط برای `holding_admin` و `holding_exec`):

```http
GET /api/v1/iam/audit-logs?per_page=30
Authorization: Bearer <HOLDING_ADMIN_TOKEN>
```

پاسخ در بخش `meta.chain_integrity` نتیجه پیمایش کامل زنجیره (`AuditLogger::verifyChain()`) را برمی‌گرداند:

```json
{
  "chain_integrity": {
    "valid": true,
    "checked_records": 42,
    "broken_at_id": null
  }
}
```

> [!CAUTION]
> در صورتی که `valid` برابر `false` و `broken_at_id` غیرخالی باشد، نشانه دستکاری مستقیم در پایگاه داده (خارج از لایه برنامه) است. مدیر سامانه باید فوراً رخداد را به‌عنوان **حادثه امنیتی بحرانی** گزارش کرده، دسترسی مستقیم DB را بررسی و پایگاه داده را با لاگ‌های Loki و آخرین Backup سالم تطبیق دهد.

---

## ۷. مدیریت SLA تیکت‌ها (OD-03) و تعارض‌های همگام‌سازی آفلاین

### ۷.۱. پایش مهلت پاسخ‌گویی (SLA)
- **آستانه‌های پیش‌فرض (`backend/config/hezar_roosta.php`):**
  - اولویت فوری (`urgent`): **۲۴ ساعت** (`SLA_URGENT_HOURS`)
  - اولویت عادی (`normal`): **۷۲ ساعت** (`SLA_NORMAL_HOURS`)
  - پیشنهادی (`suggestion`): **۱۶۸ ساعت / ۷ روز** (`SLA_SUGGESTION_HOURS`)
- **گزارش لحظه‌ای SLA:** `GET /api/v1/tickets/metrics/sla` آمار `total_tickets`، `open_tickets`، `overdue_tickets`، `on_time_rate_pct` و `avg_resolution_hours` را در محدوده ABAC برمی‌گرداند.

### ۷.۲. مدیریت و حل تعارض‌های همگام‌سازی موبایل (`Sync Conflicts`)
وقتی اپلیکیشن اندروید با `expected_version` قدیمی‌تر یا مغایر نسبت به سرور اقدام به `POST /api/v1/sync/push` کند، سرور به‌جای بازنویسی خاموش، کد `409 VERSION_CONFLICT` برگردانده و رکورد را در `sync_conflicts` ثبت می‌کند.
- **مشاهده صف تعارض‌ها:** `GET /api/v1/sync/conflicts`
- **حل تعارض (`POST /api/v1/sync/conflicts/{id}/resolve`):** صرفاً توسط `supervisor`، `company_ceo`، `holding_exec` یا `holding_admin` با یکی از سه تصمیم زیر:
  - `accepted_client`: پذیرش و ثبت گزارش ارسالی موبایل
  - `kept_server`: حفظ وضعیت سرور و رد نسخه کلاینت
  - `merged`: ثبت نسخه ادغام‌شده به همراه `resolution_notes`
- **قاعده SoD:** مجری (`executor`) نمی‌تواند تعارض ثبت‌شده توسط خودش را به‌صورت یک‌طرفه حل کند (`403 SOD_VIOLATION`).

---

## ۸. پایش، داشبورد Grafana و هشدارهای عملیاتی (`Prometheus + Loki`)

پشته پایش در `infra/monitoring/` به‌صورت پیش‌فرض راه‌اندازی شده و روی شبکه ایزوله `mgmt_net` قرار دارد:

### ۸.۱. داشبورد Grafana (`hezar-roosta-overview`)
مسیر دسترسی در Staging/Prod: `https://<domain>/monitoring/` (و در `docker-compose.dev.yml` روی `http://127.0.0.1:3001`).  
این داشبورد شامل ۷ پنل اصلی است:
1. **API Request Rate & 5xx Errors:** نرخ کل درخواست‌ها و نرخ خطاهای `5xx`
2. **Failed Logins & Rate-Limit (401/429):** تعداد ورودهای ناموفق و درخواست‌های مسدودشده توسط Rate Limiter/WAF
3. **API & AI Service P95 Latency:** تاخیر صدک ۹۵ برای Laravel Backend و FastAPI AI Service
4. **Queue Backlog & Offline Sync Errors:** تعداد کارهای معطل در صف Redis و خطاهای همگام‌سازی `/api/v1/sync/push`
5. **PostgreSQL Active Connections & Redis Memory:** اتصالات فعال دیتابیس و مصرف حافظه Redis (مگابایت)
6. **Encrypted Backup Health:** وضعیت آخرین پشتیبان‌گیری (`1 = OK`, `0 = FAILED`)
7. **Security, WAF & Error Logs (Loki):** جریان زنده لاگ‌های خطا و کدهای `403`, `429`, `5xx`

### ۸.۲. جدول هشدارهای خودکار (`infra/monitoring/alerts.yml`)

| نام هشدار (`alert`) | شرط فعال‌سازی | شدت (`severity`) | اقدام فوری مدیر سامانه |
|---|---|---|---|
| `HighHttp5xxSpike` | نرخ خطای `5xx > 2%` یا بیش از ۱۵ خطا در ۵ دقیقه (به‌مدت ۲د) | `critical` | بررسی لاگ‌های `hr-backend` و `hr-nginx` در Grafana/Loki |
| `BruteForceFailedLogins` | بیش از ۲۰ ورود ناموفق یا ۲۵ پاسخ `401/429` روی `/auth/login` در ۵ دقیقه | `high` | بررسی IPهای مهاجم در لاگ WAF/Audit و اطمینان از مسدودسازی |
| `QueueBacklogHigh` | بیش از ۵۰۰ کار در صف Redis به‌مدت ۵ دقیقه | `warning` | بررسی سلامت کانتینر `hr-queue-worker` و صف خطاها |
| `MobileSyncErrorsHigh` | بیش از ۱۰ خطای Sync یا ۱۵ پاسخ `4xx/5xx` روی `/sync/push` در ۱۰ دقیقه | `warning` | بررسی `GET /api/v1/sync/conflicts` و لاگ توکن/نسخه دستگاه‌ها |
| `BackupJobFailed` | `hezar_backup_status == 0` یا گذشت بیش از ۲۶ ساعت (`93600s`) از آخرین بکاپ موفق | `critical` | اجرای دستی `backup.sh`، بررسی فضای دیسک و کلید رمزنگاری |
| `PostgresDown` | `pg_up == 0` به‌مدت ۱ دقیقه | `critical` | بررسی وضعیت `hr-postgres`، حافظه/دیسک و اتصال `data_net` |
| `RedisDown` | `redis_up == 0` به‌مدت ۱ دقیقه | `critical` | بررسی وضعیت `hr-redis` و فایل AOF |
| `AIServiceDown` | `up{job="ai-service"} == 0` به‌مدت ۲ دقیقه | `high` | بررسی لاگ `hr-ai-service` و Healthcheck پورت `8001` |
