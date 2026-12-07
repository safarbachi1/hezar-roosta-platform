# گزارش شناخت پروژه، معماری پیشنهادی، فهرست قابلیت‌ها، ساختار تیم و برنامه اجرایی

این سند حاصل گام صفر (شناخت و آماده‌سازی) مطابق بخش ۱۷ دستورکار اجرایی است.

---

## ۱. گزارش شناخت پروژه و بررسی محیط موجود

### ۱.۱. یافته‌های مستندات موجود
در مسیر `C:\Users\Asus\.gemini\antigravity\scratch\hezar-roosta-presentation\index.html` یک ارائه ۱۷ اسلایدی («چارچوب امنیت، نظارت فنی و معماری زیرساخت | طرح هزار روستا») شناسایی شد که پیش از شروع هر تغییری در مسیر `_backups/hezar-roosta-presentation-20261207` پشتیبان‌گیری شد. نکات کلیدی مستخرج از آن سند:
- طبقه‌بندی الزامی داده در سه سطح: **عمومی / داخلی / محرمانه**.
- تفکیک سه‌گانه مسئولیت‌ها: **مجری (Build) / ناظر (QA) / مرجع پذیرش (Gate)**.
- مدل تهدید **STRIDE** با تمرکز بر ۶ سطح حمله پرریسک: `API`، `نقش‌ها`، `موبایل آفلاین`، `فایل`، `GIS` و `مسیر AI`.
- مبنای پذیرش امنیت برنامه: **OWASP ASVS 5.0 (L2 پایه + L3 برای اجزای پرریسک)**.
- مدل دسترسی ترکیبی **RBAC + ABAC** با فیلتر کردن داده‌ها در سطح شرکت، استان، روستا و پروژه.
- الزامات اپلیکیشن اندروید آفلاین: `Room` رمزنگاری‌شده، `Outbox + UUID`، `WorkManager`، `Idempotency`، `Record Version` و `Android Keystore`.

### ۱.۲. موجودی محیط توسعه میزبان (Windows)
- **PHP:** `8.3.33` و `8.4.12` (در `C:\laragon\bin\php`) به همراه **Composer `2.10.2`**.
- **Node.js:** `v22.23.2` و `npm 10.9.8` (در `C:\laragon\bin\nodejs\node-v22`) و `v20.18.0`.
- **Python:** `3.13.0` (در `C:\laragon\bin\python\python-3.13`) و `3.11`.
- **Java & Android SDK:** `JDK 17` و `Android SDK (API 34–37, build-tools 36/37)`.
- **دیتابیس/کش بومی موجود:** `MySQL 8.4.3`، `Redis 5.0.14`، `Nginx 1.30.4`، `SQLite` (در PHP).
- **کمبودهای محیطی:** `Docker Daemon` و `PostgreSQL + PostGIS` در ماشین لوکال فعال نیستند (در `OPEN_DECISIONS.md` ثبت و راهکار جایگزین دوگانه PostgreSQL/PostGIS + SQLite لوکال طراحی شده است).

---

## ۲. معماری پیشنهادی سامانه

معماری به‌صورت **API-First Modular Monolith + Isolated AI Service + Offline-First Mobile** طراحی می‌شود:

```mermaid
flowchart TB
    subgraph Public_Edge["لایه ورودی و لبه امنیتی (DMZ)"]
        U["کاربران پنل / درگاه مردم / اندروید"] --> WAF["Nginx Reverse Proxy + Rate Limit + WAF + TLS"]
    end

    subgraph App_Zone["منطقه برنامه (Application Zone)"]
        FE["Frontend Next.js RTL + Leaflet GIS"]
        BE["Laravel 11 Modular Monolith API (/api/v1)"]
        Q["Queue Worker (Redis)"]
        AI["Python FastAPI AI & Secure RAG Service"]
        FE --> BE
        WAF --> FE
        WAF --> BE
        BE --> Q
        BE <-->|"Internal Token + Anonymized/Scoped Context"| AI
    end

    subgraph Data_Zone["منطقه داده خصوصی (Data Zone)"]
        DB[("PostgreSQL + PostGIS / SQLite Dev")]
        RD[("Redis Cache & Queue")]
        S3[("S3-Compatible Object Storage (MinIO)")]
        BE --> DB
        BE --> RD
        BE --> S3
        AI --> DB
    end

    subgraph Observability["پایش و امنیت"]
        PR["Prometheus + Grafana + Loki"]
        AUD["Immutable Hash-Chained Audit Log"]
        BE --> AUD
        BE --> PR
        AI --> PR
    end
```

### ماژول‌های داخلی Laravel Modular Monolith (`backend/app/Modules/`)
1. `IAM`: کاربران، ساختار هلدینگ/شرکت، استان/شهرستان/روستا، نقش‌ها، مجوزهای RBAC+ABAC، تفویض اختیار، MFA، نشست‌ها و Audit Log.
2. `Villages`: شناسنامه جامع روستا، ظرفیت‌های کشاورزی/دامداری/شیلات/گردشگری، زیرساخت، محدودیت‌ها، شاخص‌های قابل تنظیم و موتور امتیازدهی، نظرات انسانی.
3. `Projects`: طرح‌ها و پیشنهادهای شرکت‌ها، چرخه تصویب، بودجه و نقاط عطف، پیشرفت فیزیکی و مالی، گزارش‌های روزانه/دوره‌ای، نظرات ناظر، مغایرت، اصلاحیه، توقف/ازسرگیری و تحویل.
4. `GIS`: لایه‌های مکانی، GeoJSON روستاها و پروژه‌ها، فیلتر چندلایه، تراکم/پراکندگی، مقایسه مناطق و تفکیک لایه عمومی/مدیریتی.
5. `Effectiveness`: خط مبنا، خروجی، پیامد، اشتغال، افزایش درآمد، وابستگی به حمایت بیرونی، پایش پس از اجرا و شاخص خوداتکایی پایدار.
6. `Support`: تیکتینگ، ارجاع، پیام‌رسانی داخلی، SLA، اعلان تأخیر و تاریخچه مکاتبات.
7. `PublicPortal`: درگاه عمومی با Allowlist صریح، پیگیری شکایات با کد رهگیری و دریافت بازخورد مردمی.
8. `Sync`: همگام‌سازی آفلاین موبایل با `Idempotency-Key`، `UUID`، بررسی `record_version` و ثبت تعارض بدون بازنویسی خاموش.
9. `Reporting`: گزارش‌های مدیریتی و خروجی‌های فیلترپذیر (JSON/CSV/Excel/Print PDF).

---

## ۳. فهرست کامل قابلیت‌ها (۱۰ ماژول + موبایل + امنیت)
تمام ۱۰ ماژول بخش ۶، اپلیکیشن اندروید آفلاین (بخش ۷)، کنترل‌های امنیتی STRIDE و ASVS L2 (بخش ۸)، رابط کاربری RTL (بخش ۹) و مدیریت استاندارد داده (بخش ۱۰) در جدول پذیرش زیر نگاشت شده‌اند.

---

## ۴. ساختار تیم عامل‌ها و تقسیم کار موازی
| کد عامل | نقش تخصصی | محدوده مالکیت فایل‌ها |
|---|---|---|
| `Chief Architect` (هماهنگ‌کننده) | مدیر فنی و معمار ارشد + یکپارچه‌سازی | ریشه مخزن، قرارداد API، یکپارچه‌سازی نهایی، کنترل کیفیت |
| `docs_architect` | تحلیلگر کسب‌وکار، معمار داده، امنیت STRIDE و مستندساز | `Documentation/*` (۱۶ سند الزامی) |
| `backend_engineer` | توسعه‌دهنده ارشد Backend، دیتابیس و GIS | `backend/*` |
| `ai_rag_engineer` | متخصص هوش مصنوعی، Secure RAG و GeoAI | `ai-service/*` |
| `frontend_engineer` | طراح UI/UX و توسعه‌دهنده Frontend و نقشه GIS | `frontend/*` |
| `android_engineer` | توسعه‌دهنده Android آفلاین (Kotlin/Room/WorkManager) | `android/*` |
| `devsecops_infra_engineer` | متخصص امنیت، DevSecOps، زیرساخت و Backup/Restore | `infra/*`, `.github/*` |

---

## ۵. برنامه اجرایی و معیارهای پذیرش (Acceptance Criteria)
1. **مرحله ۰ (شناخت و معماری):** پشتیبان‌گیری، ساختار مخزن، `AGENTS.md`، `OPEN_DECISIONS.md` و اسناد پایه.
2. **مرحله ۱ و ۲ و ۳ و ۶ (Backend Core + ماژول‌ها):** نصب/ساخت Laravel 11، جداول، Seed آزمایشی (`Demo`)، APIهای نسخه `v1`، RBAC+ABAC، گردش‌کار پروژه، GIS، اثربخشی و پشتیبانی + عبور ۱۰۰٪ تست‌های PHPUnit (شامل تست‌های منفی BOLA/IDOR و تفکیک وظایف).
3. **مرحله ۴ (سرویس AI & Secure RAG):** ساخت FastAPI، فیلتر مجوز پیش از بازیابی، گارد Prompt Injection، ناشناس‌سازی داده محرمانه، تحلیل تناسب طرح و بازخورد مردم + عبور ۱۰۰٪ تست‌های Pytest.
4. **مرحله ۲/۳/۶/۸/۹ (Frontend RTL & Public Portal):** ساخت Next.js RTL با Design System منسجم، پنل‌های ۷ نقش، نقشه تعاملی ایران، چرخه طرح‌ها، ارزیابی اثربخشی، دستیار هوشمند، مرکز پشتیبانی و درگاه عمومی + Build بدون خطا + آزمون واقعی مرورگر.
5. **مرحله ۵ (Android آفلاین):** پروژه Kotlin با Room + WorkManager + Keystore + Outbox Sync + تست واحد.
6. **مرحله ۷ (زیرساخت، امنیت، اسناد و QA نهایی):** Docker Compose + Nginx WAF + Prometheus/Grafana/Loki + CI/CD + اسکریپت و تست عملی Backup/Restore + تکمیل ۱۶ سند `Documentation/` + آزمون یکپارچه و امنیتی نهایی.

---

## ۶. ریسک‌ها و اقدامات کنترلی
1. **ریسک نشت داده بین شرکت‌ها/استان‌ها (BOLA/IDOR):** اجبار Scope Filtering در Query Builder و تست خودکار منفی برای هر Endpoint.
2. **ریسک نشت داده محرمانه از مسیر AI یا درگاه عمومی:** تفکیک Endpoint عمومی با DTOهای Allowlist و اعمال Pre-Retrieval RBAC/ABAC در `ai-service`.
3. **ریسک تعارض همگام‌سازی آفلاین:** استفاده از `client_uuid`، `Idempotency-Key` و `expected_version`؛ ثبت تعارض در جدول `sync_conflicts` برای تصمیم ناظر.
4. **ریسک عدم دسترسی Docker/PostGIS در ماشین میزبان:** انتزاع Spatial Repository و ارائه پیکربندی کامل PostgreSQL+PostGIS در Docker Compose برای Staging.
