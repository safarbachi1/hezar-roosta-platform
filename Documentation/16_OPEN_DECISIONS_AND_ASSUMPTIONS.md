# فهرست تصمیم‌های باز، پیاده‌سازی‌های پیکربندی‌پذیر و فرضیات پروژه

**شناسه سند:** `DOC-16`  
**نسخه:** ۱.۰  
**هم‌ترازی با مخزن:** همگام با فایل ریشه [`OPEN_DECISIONS.md`](../OPEN_DECISIONS.md)، پیکربندی [`backend/config/hezar_roosta.php`](../backend/config/hezar_roosta.php)، [`ai-service/.env.example`](../ai-service/.env.example) و [`infra/.env.example`](../infra/.env.example)

---

> [!NOTE]
> مطابق قواعد پروژه، هیچ‌یک از ابهام‌های کسب‌وکار یا محدودیت‌های زیرساختی نباید پیشرفت پیاده‌سازی را متوقف کنند. تمام تصمیم‌های باز (`OD-01` تا `OD-07`) به‌صورت **پیکربندی‌پذیر (Configurable)** در کد و تنظیمات پیاده‌سازی شده‌اند تا مالک پروژه در هر زمان بتواند بدون بازنویسی هسته سامانه، مقادیر نهایی را اعمال کند.

---

## ۱. تصمیم‌های باز نیازمند تأیید نهایی مالک پروژه (`OD-01` تا `OD-07`)

| شناسه | موضوع تصمیم | فرض موقت پیاده‌سازی‌شده در کد | محل پیکربندی در مخزن | وضعیت |
|---|---|---|---|---|
| **OD-01** | شاخص‌ها و وزن امتیازدهی انتخاب ۱۰۰۰ روستا | در `DatabaseSeeder.php` و `VillageScoringService.php`، مجموع وزن ۱۰۰٪ در ۶ ردیف فعال پوشش داده شده که ۴ ظرفیت بخشی (کشاورزی/دامداری/شیلات/گردشگری) را زیر `sector_capacity` جمع می‌کند: `population_workforce` (۱۵٪)، `water_soil` (۲۰٪)، `sector_capacity` (۲۵٪)، `infrastructure` (۱۵٪)، `market_access` (۱۵٪)، `social_readiness` (۱۰٪) — هم‌راستا با خلاصه ۷ شاخص پایه در `OPEN_DECISIONS.md` | قابل ویرایش زنده با `PUT /api/v1/villages/scoring-criteria` توسط `holding_admin` یا `holding_exec` و بازمحاسبه خودکار (`ScoringCriterionController`) | باز (پیش‌فرض فعال و قابل تنظیم) |
| **OD-02** | آستانه بودجه نیازمند تصویب هیئت‌مدیره هلدینگ در برابر شرکت تابعه | طرح‌های تا سقف **۵ میلیارد ریال** (`5,000,000,000` ریال) با تأیید مدیرعامل شرکت + ناظر، و طرح‌های بالای این سقف مستلزم تصویب نهایی هلدینگ | `GOVERNANCE_HOLDING_BUDGET_THRESHOLD_RIAL` در `backend/config/hezar_roosta.php` و `AI_HOLDING_BUDGET_THRESHOLD_IRR` در `ai-service/.env.example` | باز |
| **OD-03** | مهلت پاسخ‌گویی (SLA) تیکت‌ها و شکایات مردمی | اولویت فوری (`urgent`): **۲۴ ساعت**، عادی (`normal`): **۷۲ ساعت**، پیشنهادی (`suggestion`): **۱۶۸ ساعت (۷ روز)** | `SLA_URGENT_HOURS`، `SLA_NORMAL_HOURS`، `SLA_SUGGESTION_HOURS` در `backend/config/hezar_roosta.php` و منطق `SlaService` | باز |
| **OD-04** | ارائه‌دهنده مدل زبانی (LLM) در محیط Production | معماری **Provider-Agnostic**: در لوکال و پیش‌فرض Staging موتور بومی Hybrid BM25 + TF-IDF و تحلیل‌گرهای توضیح‌پذیر بدون نیاز به کلید API خارجی؛ در Production قابل اتصال به مدل بومی (`vLLM`/`Ollama`) یا API مجاز پس از لایه پالایش `anonymizer.py` و `prompt_guard.py` | `AI_EXTERNAL_LLM_ENABLED=false`، `AI_EXTERNAL_LLM_ENDPOINT` در `ai-service/.env.example` و `AI_LLM_PROVIDER=local` در `infra/.env.example` | باز |
| **OD-05** | سرویس نقشه پایه (Base Map Tile Provider) در ایران | پشتیبانی از Tile Server قابل تعویض (پیش‌فرض نمونه OpenStreetMap یا سرور نقشه بومی/آفلاین ایران) به‌همراه ذخیره لایه‌های GeoJSON مرزی و مختصات در پایگاه داده | `NEXT_PUBLIC_TILE_SERVER_URL` در `infra/.env.example` و سیاست `img-src` هدر CSP در `infra/nginx/default.conf` | باز |
| **OD-06** | درگاه پیامکی / OTP برای MFA و پیگیری شکایت مردمی | استفاده از درایور شبیه‌ساز `log` (ثبت OTP در لاگ سرور) به همراه پشتیبانی از `TOTP` Authenticator؛ اتصال به درگاه پیامک تاییدشده (نظیر کاوه‌نگار) پس از دریافت کلید و مجوز | `MFA_OTP_DRIVER=log` در `backend/.env.example` و `MFA_DRIVER` / `OTP_SMS_DRIVER` در `infra/.env.example` و `AuthController` | باز |
| **OD-07** | تعداد و نام رسمی شرکت‌های تابعه اولیه | ۴ شرکت تابعه نمونه (`is_demo = true`): «شرکت کشت و صنعت مردمی» (`agriculture`)، «شرکت دامپروری پایدار روستا» (`livestock`)، «شرکت آبزیان اقتصاد مردمی» (`fisheries`) و «شرکت بوم‌گردی هزار روستا» (`tourism`) | جدول `organizations` و `DatabaseSeeder.php` (قابل توسعه بدون تغییر کد) | باز |

---

## ۲. محدودیت‌های محیط میزبان کشف‌شده و راهکارهای جایگزین (`ENV-01` تا `ENV-03`)

| شناسه | محدودیت کشف‌شده در محیط میزبان | اثر بر اجرا | جایگزین عملی پیاده‌سازی‌شده و تاییدشده |
|---|---|---|---|
| **ENV-01** | سرویس Docker Daemon و دستور `docker` روی میزبان ویندوزی فعال نیستند (`C:\Program Files\Docker\Docker` فاقد CLI/Daemon فعال است) | عدم امکان اجرای زنده کانتینرهای `postgis`، `minio`، `prometheus`، `grafana` و `loki` روی این ماشین | تدوین کامل `infra/docker-compose.yml`، `Dockerfile`ها، تنظیمات Nginx/WAF و Monitoring برای سرور Staging/Production لینوکس؛ و اجرای کامل بومی سرویس‌ها با PHP 8.3/8.4، Node 22، Python 3.13 و Redis/SQLite در ویندوز |
| **ENV-02** | پایگاه داده PostgreSQL + PostGIS روی ماشین میزبان نصب نیست | عدم امکان اتصال زنده لوکال به موتور PostGIS | پیاده‌سازی **Spatial Repository Abstraction** در لایه Backend: در محیط Staging/Production از نوع `geometry(Point, 4326)` و توابع PostGIS (`ST_DWithin`, `ST_AsGeoJSON`) و در SQLite لوکال از ستون‌های `lat/lng` + `geojson` و محاسبات دقیق Haversine/BoundingBox استفاده می‌شود تا تمام آزمون‌های یکپارچه و مکانی به‌طور واقعی اجرا شوند |
| **ENV-03** | عدم اتصال به دستگاه موبایل فیزیکی اندروید، سرور ایمیل واقعی یا سرور Production عمومی | عدم امکان آزمون میدانی روی سخت‌افزار واقعی موبایل یا انتشار آنلاین | ساخت کامل اپلیکیشن بومی Kotlin + Jetpack Compose + Room + WorkManager + Keystore و اجرای آزمون‌های واحد با Gradle/Java 17 و Robolectric، با رعایت اکید ممنوعیت انتشار عمومی یا خروج داده محرمانه |

---

## ۳. فرضیات کلیدی معماری و کسب‌وکار (Project Assumptions)

1. **استاندارد مختصات جغرافیایی:** تمام نقاط روستاها و پروژه‌ها در سیستم مرجع استاندارد **WGS 84 (`SRID 4326`)** در محدوده جغرافیایی ایران اعتبارسنجی و ذخیره می‌شوند.
2. **واحد پولی و زمان:** تمام مبالغ بودجه و هزینه‌کرد در هسته API با واحد **ریال ایران (IRR)** و نوع عددی صحیح (`integer`/`bigint`) ذخیره می‌شوند و منطقه زمانی پایه سامانه **`Asia/Tehran`** است.
3. **استاندارد داده‌های آزمایشی (`Demo`):** تمام داده‌های ایجادشده توسط `DatabaseSeeder` دارای فیلد `is_demo = true` هستند و در گزارش‌های تحلیلی از داده‌های واقعی عملیاتی تفکیک می‌شوند. هیچ داده اقتصادی جعلی به‌عنوان داده واقعی تولید نمی‌شود.
4. **مرز دسترسی اپلیکیشن موبایل:** اپلیکیشن اندروید به‌طور پیش‌فرض برای عملیات آفلاین نقش‌های میدانی (`executor`, `village_lead`, `provincial_rep`, `supervisor`) طراحی شده و تمام تراکنش‌های آن با `Idempotency-Key` و کنترل نسخه `record_version` بدون بازنویسی خاموش انجام می‌شود.
5. **تفکیک شاخص‌های فنی و اقتصادی:** متریک‌های پایداری سامانه (`http_requests_total`, Latency، صف Redis و وضعیت Backup) در لایه Prometheus/Grafana کاملاً مجزا از شاخص‌های اثربخشی اقتصادی-اجتماعی روستاها (`EffectivenessBaseline` / `EffectivenessEvaluation`) نگهداری و پایش می‌شوند.

---

## ۴. چک‌لیست بستن تصمیم‌های باز پیش از ورود به Production (Go-Live Sign-Off)

پیش از انتقال نهایی سامانه به محیط Production، مالک پروژه و تیم فنی باید موارد زیر را رسماً تأیید و در `.env` نهایی اعمال کنند:

- [ ] **OD-01:** تصویب نهایی شاخص‌ها و اوزان امتیازدهی ۱۰۰۰ روستا و اجرای `PUT /api/v1/villages/scoring-criteria` با داده‌های مصوب.
- [ ] **OD-02:** تأیید آستانه سقف تصویب بودجه شرکت‌های تابعه و تنظیم `GOVERNANCE_HOLDING_BUDGET_THRESHOLD_RIAL` و `AI_HOLDING_BUDGET_THRESHOLD_IRR`.
- [ ] **OD-03:** تصویب SLA تیکت‌ها و شکایات مردمی و تنظیم `SLA_URGENT_HOURS` / `SLA_NORMAL_HOURS` / `SLA_SUGGESTION_HOURS`.
- [ ] **OD-04:** تعیین ارائه‌دهنده نهایی LLM (بومی داخلی یا API تاییدشده با ناشناس‌سازی اجباری) و تکمیل متغیرهای `AI_LLM_PROVIDER` و `AI_EXTERNAL_LLM_*`.
- [ ] **OD-05:** تعیین سرور نقشه پایه ایران (`NEXT_PUBLIC_TILE_SERVER_URL`) و به‌روزرسانی لیست مجاز `img-src` در `infra/nginx/default.conf`.
- [ ] **OD-06:** اتصال درایور پیامکی واقعی (یا الزام TOTP برای تمام نقش‌های حساس) و غیرفعال‌سازی درایور `log` در Production.
- [ ] **OD-07:** ثبت رسمی شناسه ملی، نام و ساختار هلدینگ و شرکت‌های تابعه واقعی جایگزین داده‌های `is_demo = true`.
