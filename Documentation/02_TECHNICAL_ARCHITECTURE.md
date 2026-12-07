# سند معماری فنی — سامانه جامع «طرح هزار روستا»

**نسخه سند:** ۱.۰  
**الگوی معماری:** API-First Modular Monolith + Isolated AI Service + Offline-First Mobile  
**مرجع امنیتی:** OWASP ASVS 5.0.0 (L2 پایه + L3 اجزای پرریسک) و تقسیم‌بندی شبکه ۴ لایه

---

## ۱. اصول بنیادین معماری

1. **API-First:** تمام مصرف‌کنندگان (وب Next.js، اپلیکیشن Android و یکپارچه‌سازی‌های آتی) از یک قرارداد رسمی واحد با پیشوند `/api/v1` استفاده می‌کنند (`Documentation/API_CONTRACT_V1.md`).
2. **Modular Monolith در Backend:** هسته کسب‌وکار با **Laravel 11** در قالب ماژول‌های مستقل با مرزهای مشخص (`backend/app/Modules/*`) پیاده‌سازی می‌شود تا ضمن جلوگیری از پیچیدگی توزیع‌شده زودهنگام، امکان جداسازی ماژول‌ها در آینده حفظ شود.
3. **سرویس هوش مصنوعی ایزوله (`ai-service/`):** پردازش‌های NLP، RAG، ارزیابی تناسب طرح و تشخیص مغایرت در سرویس مستقل **Python 3.13 + FastAPI** اجرا می‌شوند و هرگز مستقیماً در معرض اینترنت عمومی قرار نمی‌گیرند.
4. **Offline-First در عملیات میدانی:** اپلیکیشن Android با فرض قطع بودن اینترنت در مناطق روستایی طراحی شده و چرخه کار را از طریق `Room -> Outbox -> WorkManager -> Sync API` تضمین می‌کند.
5. **انتزاع لایه مکانی (Dual Spatial Abstraction):** برای سازگاری هم‌زمان با محیط Production (`PostgreSQL + PostGIS`) و محیط توسعه لوکال بدون Docker (`SQLite` طبق `ENV-02`)، تمام عملیات مکانی از طریق لایه `SpatialRepository` انتزاع می‌شوند.

---

## ۲. نمودار کلان اجزا و جریان داده

```mermaid
flowchart TB
    subgraph Clients["کاربران و کلاینت‌ها"]
        WEB["مرورگر وب (پنل مدیریتی و درگاه مردم)"]
        AND["اپلیکیشن میدانی Android (Offline-First)"]
    end

    subgraph DMZ["منطقه لبه و DMZ"]
        CDN["DNS / TLS Termination (443 Only)"]
        WAF["Nginx Reverse Proxy + WAF + Rate Limit"]
        CDN --> WAF
    end

    subgraph AppZone["منطقه برنامه (Application Zone - Private Subnet)"]
        FE["Frontend: Next.js RTL + Tailwind + Leaflet"]
        BE["Backend: Laravel 11 Modular Monolith (/api/v1)"]
        QW["Queue Worker (Laravel Horizon / Redis Queue)"]
        AI["AI Service: Python FastAPI (/ai/v1) - Internal Only"]

        WAF -->|"Static & SSR"| FE
        WAF -->|"/api/v1/*"| BE
        FE -->|"API Requests"| BE
        BE -->|"Async Jobs (Email, Sync, File Scan, AI)"| QW
        BE <-->|"Internal Service Token + Signed User Scope"| AI
    end

    subgraph DataZone["منطقه داده خصوصی (Data Zone - No Public IP)"]
        PG[("PostgreSQL 16 + PostGIS / SQLite Dev")]
        RD[("Redis 7 (Cache, Sessions, Queue, RateLimit)")]
        S3[("MinIO / S3 Private Object Storage")]
        AUD[("Immutable Hash-Chained Audit Log")]

        BE --> PG
        BE --> RD
        BE --> S3
        BE --> AUD
        QW --> PG
        QW --> S3
        AI -->|"Read-Only Scoped Retrieval / Vector Index"| PG
    end

    subgraph MgmtZone["منطقه مدیریت، پایش و امنیت (Management Zone)"]
        BST["VPN / Bastion Host (SSH Access Only)"]
        OBS["Prometheus + Grafana + Loki"]
        BCK["Encrypted 3-2-1 Backup Vault"]

        BE -.->|"Metrics & Structured Logs"| OBS
        AI -.->|"Metrics & AI Audit Logs"| OBS
        PG -.->|"PITR & Encrypted Snapshots"| BCK
    end

    WEB --> CDN
    AND -->|"HTTPS + Idempotency-Key"| CDN
```

---

## ۳. معماری شبکه ۴ لایه و مرزبندی ترافیک

مطابق معماری مرجع شبکه (اسلاید ۸ و ۹ ارائه مرجع)، شبکه سامانه به چهار منطقه ایزوله تقسیم می‌شود:

| منطقه شبکه | اجزای مستقر | دسترسی ورودی مجاز | دسترسی خروجی مجاز |
|---|---|---|---|
| **۱. DMZ / Edge** | Nginx Reverse Proxy، WAF، TLS 1.2/1.3 Termination | پورت `443` از اینترنت (پورت `80` صرفاً Redirect به `443`) | هدایت ترافیک معتبر فقط به `FE` و `BE` روی پورت‌های داخلی |
| **۲. Application Zone** | Next.js، Laravel API، Queue Worker، FastAPI AI Service | فقط از لایه DMZ (و ارتباط بین `BE` و `AI` با توکن داخلی) | اتصال به Data Zone؛ خروجی اینترنت (`Egress`) مسدود مگر به مقاصد ثبت‌شده در Egress Filter |
| **۳. Data Zone** | PostgreSQL + PostGIS، Redis، MinIO Object Storage | فقط از Subnetهای مجاز Application Zone با احراز هویت و TLS | ندارد (فاقد Public IP و فاقد دسترسی به اینترنت) |
| **۴. Management Zone** | Bastion/VPN، Prometheus، Grafana، Loki، Backup Storage | دسترسی مدیران صرفاً از طریق VPN/Bastion و MFA | جمع‌آوری متریک و لاگ و دریافت Backupهای رمزنگاری‌شده |

---

## ۴. ساختار ماژولار داخلی Backend (`Laravel 11`)

هسته بک‌اند در مسیر `backend/app/Modules/` به ۹ ماژول دامنه با مسئولیت‌های ایزوله تقسیم شده است:

```mermaid
flowchart LR
    API["API Gateway / Middlewares (Sanctum, MFA, Idempotency, RateLimit, Audit)"]

    subgraph CoreModules["ماژول‌های هسته (backend/app/Modules)"]
        IAM["IAM (Users, Roles, ABAC Scopes, Delegations, Audit)"]
        VIL["Villages (Profiles, Capacities, Scoring Engine, Reviews)"]
        PRJ["Projects (Proposals, State Machine, Milestones, Reports, Discrepancies)"]
        GIS["GIS (GeoJSON Layers, Spatial Analytics, PostGIS/SQLite Adapter)"]
        EFF["Effectiveness (Baselines, Impact Evaluations, Self-Reliance Verdict)"]
        SUP["Support (Tickets, Routing, SLA Monitor, Notifications)"]
        PUB["PublicPortal (Strict Allowlist DTOs, Tracking Code, Public AI Proxy)"]
        SYN["Sync (Bootstrap, Idempotent Push, Version Check, Conflicts)"]
        REP["Reporting (Role Dashboards, Scoped CSV/JSON/Excel Exports)"]
    end

    API --> IAM
    API --> VIL
    API --> PRJ
    API --> GIS
    API --> EFF
    API --> SUP
    API --> PUB
    API --> SYN
    API --> REP

    PRJ -->|"Scope Check"| IAM
    PRJ -->|"AI Evaluation"| AI_CLIENT["Internal AI Gateway Client"]
    GIS -->|"Public Map Strip"| PUB
    SYN -->|"Upsert Reports/Reviews"| PRJ
    SYN -->|"Upsert Reviews"| VIL
```

### الگوهای مهندسی کلیدی در Backend
1. **Middleware زنجیره‌ای امنیتی:**
   - `ForceJsonResponse`: تضمین خروجی استاندارد JSON.
   - `EnsureMfaVerified`: اجباری برای نقش‌های مدیریتی و حساس پیش از دسترسی به عملیات مدیریتی.
   - `EnforceIdempotency`: بررسی هدر `Idempotency-Key` (UUID v4) برای مسیرهای `POST /sync/push` و عملیات تغییر وضعیت حساس.
   - `ScopeContextResolver`: استخراج خودکار محدوده مجاز کاربر (`company_ids`, `province_ids`, `village_ids`, `project_ids`) از تخصیص‌های فعال و تفویض اختیارهای منقضی‌نشده.
2. **Policy & Query Scope:** هر Model اصلی دارای `Scopeable` Trait و Laravel Policy است تا فیلتر ABAC هم در لیست‌ها (`index`) و هم در دسترسی مستقیم (`show/update/delete`) در سطح SQL اعمال شود و از BOLA/IDOR جلوگیری کند.
3. **Immutable Audit Service:** ثبت تمام رویدادهای حساس با زنجیره SHA-256 (`prev_hash` + Payload + `created_at`).

---

## ۵. جریان تعامل کلیدی ۱: همگام‌سازی آفلاین اندروید

```mermaid
sequenceDiagram
    autonumber
    participant Field as کاربر میدانی (Android)
    participant Room as Room Encrypted DB + Outbox
    participant WM as WorkManager
    participant API as Backend Sync API (/api/v1/sync/push)
    participant DB as PostgreSQL / SyncConflicts
    participant Sup as ناظر (Web Panel)

    Field->>Room: ثبت گزارش پیشرفت + عکس + GPS (آفلاین)
    Room->>Room: ایجاد client_uuid + expected_version + صف Outbox
    Note over Room,WM: انتظار تا برقراری شبکه معتبر
    WM->>API: POST /sync/push (Bearer Token + Idempotency-Key + Batch)
    API->>API: اعتبارسنجی Sanctum + ABAC Scope + Idempotency-Key
    alt کلید Idempotency تکراری یا client_uuid موجود
        API-->>WM: وضعیت duplicate_ignored (بدون ثبت مجدد)
    else expected_version == current record_version
        API->>DB: ذخیره گزارش/پیوست + افزایش record_version + Audit Log
        API-->>WM: وضعیت synced + نسخه جدید
        WM->>Room: به‌روزرسانی وضعیت Outbox به SYNCED
    else expected_version != current record_version (تعارض نسخه)
        API->>DB: ثبت در sync_conflicts (بدون بازنویسی خاموش!)
        API-->>WM: وضعیت conflict + conflict_id
        Sup->>API: بررسی تعارض در پنل و انتخاب نسخه معتبر (POST /sync/conflicts/{id}/resolve)
    end
```

---

## ۶. جریان تعامل کلیدی ۲: دستیار هوش مصنوعی و Secure RAG

```mermaid
sequenceDiagram
    autonumber
    participant User as کاربر مجاز (یا شهروند در درگاه عمومی)
    participant FE as Frontend (Next.js)
    participant BE as Backend AI Proxy (/api/v1/ai/assistant/query)
    participant AI as AI Service (FastAPI :8001)
    participant RAG as Scoped Knowledge Index
    participant LLM as Local Engine / External LLM (Optional)

    User->>FE: ارسال پرسش یا درخواست تحلیل طرح
    FE->>BE: ارسال درخواست به همراه JWT/Sanctum Token
    BE->>BE: احراز هویت + استخراج RBAC/ABAC Scope کاربر + ثبت Audit Intent
    BE->>AI: فراخوانی داخلی با X-Internal-Token + user_scope امضاشده
    AI->>AI: بررسی Prompt Injection Guard روی ورودی
    alt تشخیص تلاش Prompt Injection
        AI-->>BE: مسدودسازی (422 PROMPT_INJECTION_BLOCKED) + هشدار امنیتی
    else ورودی امن
        AI->>RAG: بازیابی اسناد با Pre-Filter اجباری user_scope و classification
        AI->>AI: اجرای لایه ناشناس‌سازی PII و مالی (در صورت خروج به مدل بیرونی)
        AI->>LLM: تولید تحلیل با System Prompt ایزوله
        AI-->>BE: پاسخ شامل answer, sources, confidence, uncertainty_notice
        BE->>BE: ثبت نتیجه در ai_query_logs و Audit Log
        BE-->>FE: نمایش به کاربر با نشانگر منابع و یادآوری تصمیم انسانی (HITL)
    end
```

---

## ۷. پشته فنی تفصیلی

| لایه | فناوری انتخاب‌شده | نقش و دلیل انتخاب |
|---|---|---|
| **Backend Core** | PHP 8.3+ / Laravel 11 | توسعه سریع و استاندارد Modular Monolith، پشتیبانی بومی از Policy، Queue، Validation، Sanctum و اکوسیستم آزمون PHPUnit |
| **Database & GIS** | PostgreSQL 16 + PostGIS (Production/Staging) · SQLite Spatial Abstraction (Local Dev) | پشتیبانی دقیق از هندسه `SRID 4326`، ایندکس مکانی GIST و تراکنش‌های ACID در Production؛ اجرای کامل بدون وابستگی به Docker در Dev طبق ENV-02 |
| **Cache & Queue** | Redis | کش کوئری‌های پرتکرار، مدیریت Rate Limit، قفل‌های Idempotency و صف پردازش‌های غیرهمزمان |
| **Object Storage** | MinIO / S3-Compatible | جداسازی فایل‌های آپلودی از Web Root، امکان Presigned URL محدود به زمان و سیاست‌های رمزنگاری/بکاپ |
| **Frontend Web** | Next.js (App Router) + TypeScript + Tailwind CSS (RTL) + Leaflet | رندر سریع، طراحی ماژولار نقش‌محور، نقشه تعاملی سبک با لایه‌های GeoJSON ایران و پشتیبانی بومی RTL |
| **AI Service** | Python 3.13 + FastAPI + Pydantic + Pytest | اکوسیستم غنی پردازش متن و RAG، جداسازی کامل بار AI و ایزوله‌سازی امنیت مدل از هسته تراکنشی |
| **Mobile App** | Kotlin + Jetpack Compose + Room + SQLCipher/Keystore + WorkManager + Retrofit | اپلیکیشن مدرن و واکنش‌گرا با پشتیبانی ذاتی از صف پس‌زمینه پایدار و رمزنگاری سخت‌افزاری کلیدها |
| **Edge & Ops** | Nginx + ModSecurity/WAF + Docker Compose + Prometheus + Grafana + Loki | کنترل متمرکز ورودی TLS، حفاظت از حملات لایه ۷، مشاهده‌پذیری متمرکز و استقرار تکرارپذیر |

---

## ۸. برآورد اولیه زیرساخت پایلوت و توسعه آتی

مطابق اسلاید ۱۷ ارائه مرجع معماری، برآورد اولیه برای استقرار پایلوت به شرح زیر است (مشروط به بازبینی پس از آزمون بار، نرخ هم‌زمانی کاربران و حجم آپلود تصاویر میدانی):

| جزء زیرساخت | مشخصات اولیه پایلوت | پیکربندی بهره‌برداری توسعه‌یافته (HA) |
|---|---|---|
| **سرور برنامه (Web + API + AI)** | ۴ هسته پردازشی، ۸ تا ۱۶ گیگابایت RAM | حداقل ۲ نود برنامه پشت Load Balancer + نود مستقل AI |
| **پایگاه داده (PostgreSQL + PostGIS)** | ۴ هسته پردازشی، ۱۶ گیگابایت RAM، دیسک NVMe حدود ۵۰۰ گیگابایت | کلاستر Primary + Standby با Streaming Replication و PITR |
| **کش و صف (Redis)** | ۲ تا ۴ هسته، ۴ تا ۸ گیگابایت RAM | Redis Sentinel یا کلاستر با Persistence فعال |
| **ذخیره‌ساز فایل (MinIO / S3)** | شروع با ۲۰۰ گیگابایت قابل توسعه | مخزن چندنودی / S3 با Versioning و اسکن بدافزار |
| **پشتیبان‌گیری (Backup Vault)** | مخزن مستقل و رمزنگاری‌شده (الگوی 3-2-1) | ذخیره Off-site با آزمون خودکار و دوره‌ای Restore |

> [!IMPORTANT]
> تعداد ۱۰۰۰ روستا به‌تنهایی معیار ظرفیت‌سنجی نهایی نیست؛ ظرفیت نهایی پیش از Go-Live باید بر اساس تعداد کاربران هم‌زمان، RPS در ساعات اوج ثبت گزارش میدانی، حجم عکس‌های ارسالی و نتایج آزمون بار تصویب شود.
