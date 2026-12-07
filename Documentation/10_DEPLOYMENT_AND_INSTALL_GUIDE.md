# راهنمای نصب، پیکربندی و استقرار سامانه «طرح هزار روستا»

**شناسه سند:** `DOC-10`  
**نسخه:** ۱.۰  
**استاندارد مرجع:** OWASP ASVS 5.0 (V13/V14 Configuration)، تفکیک شبکه‌های Zero-Trust (`infra/docker-compose.yml`)  
**مخاطبان:** مهندسان DevOps، مدیران زیرساخت، تیم توسعه و استقرار

---

> [!IMPORTANT]
> پیش از استقرار در محیط **Staging** یا **Production**، تمام مقادیر نمونه `CHANGE_ME_*` در `infra/.env` باید با اسرار واقعی و تصادفی جایگزین شوند. هرگز فایل `.env` واقعی، کلید خصوصی TLS یا حساب‌های آزمایشی (`DEMO_CREDENTIALS.md`) را در مخزن کد یا محیط عمومی منتشر نکنید.

---

## ۱. معماری استقرار و توپولوژی شبکه‌ها

سامانه «طرح هزار روستا» دارای ۴ لایه اجرایی است که در محیط‌های **Staging / Production** از طریق Docker Compose با جداسازی کامل شبکه‌ها (`infra/docker-compose.yml`) و در محیط **توسعه لوکال ویندوز** به‌صورت بومی (Native) اجرا می‌شوند.

```mermaid
flowchart LR
    Internet((کاربر / اینترنت)) -->|HTTPS :443 / HTTP :80->301| Nginx["hr-nginx<br/>ModSecurity WAF + TLS 1.2/1.3"]
    subgraph edge_net["edge_net (Public Ingress)"]
        Nginx
        Frontend["hr-frontend<br/>Next.js :3000"]
    end
    subgraph app_net["app_net (internal: true)"]
        Nginx -->|FastCGI :9000| Backend["hr-backend<br/>Laravel 11 PHP-FPM"]
        Nginx --> Frontend
        Backend -->|HTTP :8001 + X-Internal-Token| AI["hr-ai-service<br/>Python FastAPI"]
        Worker["hr-queue-worker<br/>Laravel Queue"]
    end
    subgraph data_net["data_net (internal: true - NO Frontend)"]
        Postgres[("hr-postgres<br/>PostGIS 16-3.4 :5432")]
        Redis[("hr-redis<br/>Redis 7 :6379")]
        MinIO[("hr-minio<br/>S3 Private :9000/:9001")]
    end
    subgraph mgmt_net["mgmt_net (internal: true)"]
        Prom["hr-prometheus :9090"]
        Loki["hr-loki :3100"]
        Promtail["hr-promtail"]
        Grafana["hr-grafana :3000"]
        Exporters["postgres/redis/nginx exporters"]
    end
    Backend --> Postgres
    Backend --> Redis
    Backend --> MinIO
    Worker --> Postgres
    Worker --> Redis
    Worker --> MinIO
    AI --> Postgres
    AI --> Redis
    Prom --> Exporters
    Prom --> AI
    Prom -->|":8080/api/v1/metrics"| Nginx
    Promtail --> Loki
    Grafana --> Prom
    Grafana --> Loki
```

### جدول تفکیک شبکه‌های Docker (Zero-Trust Segmentation)

| نام شبکه | نوع (`internal`) | سرویس‌های متصل | قانون امنیتی کلیدی |
|---|---|---|---|
| `edge_net` | Bridge خارجی | `nginx`، `frontend` | تنها نقطه ورود ترافیک بیرونی پورت‌های `80` و `443` |
| `app_net` | `internal: true` | `nginx`، `frontend`، `backend`، `queue-worker`، `ai-service`، `prometheus` | مسدود بودن دسترسی مستقیم اینترنت به لایه برنامه و AI |
| `data_net` | `internal: true` | `postgres`، `redis`، `minio`، `minio-init`، `backend`، `queue-worker`، `ai-service`، `postgres-exporter`، `redis-exporter` | سرویس `frontend` **هیچ اتصالی** به `data_net` ندارد |
| `mgmt_net` | `internal: true` | `nginx`، `ai-service`، `prometheus`، `loki`، `promtail`، `grafana`، Exporterها | دسترسی به `/api/v1/metrics` و `/stub_status` روی پورت `8080` فقط از زیرشبکه‌های خصوصی |

---

## ۲. راهنمای استقرار Staging / Production با Docker Compose

### ۲.۱. پیش‌نیازهای سخت‌افزاری و نرم‌افزاری سرور لینوکس
- **سیستم‌عامل پیشنهادی:** Ubuntu 22.04 / 24.04 LTS یا Debian 12 (x86_64) با فایروال فعال (`ufw` یا `nftables`) که فقط پورت‌های `80` و `443` را روی اینترنت و `SSH` را صرفاً از VPN/Bastion باز می‌گذارد.
- **نرم‌افزارها:** Docker Engine 24+ و Docker Compose Plugin v2.20+، `openssl`، `tar`، و ابزار اختیاری `mc` (MinIO Client) برای پشتیبان‌گیری ابری.
- **منابع پیشنهادی Staging:** ۴ هسته CPU، ۸ گیگابایت RAM، ۵۰ گیگابایت دیسک SSD.
- **منابع پیشنهادی Production:** ۸ هسته CPU، ۱۶ تا ۳۲ گیگابایت RAM، ۲۰۰ گیگابایت دیسک NVMe با دیسک مجزا برای `/var/backups/hezar-roosta`.

### ۲.۲. گام ۱ — آماده‌سازی فایل متغیرهای محیطی (`infra/.env`)
فایل الگو را کپی کرده و تمام مقادیر حساس را جایگزین کنید:

```bash
cd /opt/hezar-roosta-platform
cp infra/.env.example infra/.env
chmod 600 infra/.env
```

متغیرهای حیاتی که حتماً باید پیش از بالا آوردن پشته تنظیم شوند (برگرفته از `infra/.env.example` و `infra/docker-compose.yml`):

| متغیر | توضیح و الزام امنیتی |
|---|---|
| `APP_ENV` / `APP_DEBUG` | در Staging/Prod باید `production` و `false` باشد |
| `APP_KEY` | کلید رمزنگاری Laravel (فرمت `base64:...` تولیدی با `php artisan key:generate --show`) |
| `APP_URL` و `SANCTUM_STATEFUL_DOMAINS` | دامنه واقعی HTTPS سامانه (مثلاً `https://hezar-roosta.example.ir`) |
| `DB_PASSWORD` | گذرواژه قوی حداقل ۳۲ کاراکتری برای PostgreSQL + PostGIS |
| `REDIS_PASSWORD` | گذرواژه قوی حداقل ۳۲ کاراکتری برای Redis (`FLUSHALL` و `FLUSHDB` در Compose غیرفعال شده‌اند) |
| `MINIO_ROOT_USER` / `MINIO_ROOT_PASSWORD` | اعتبارنامه ادمین MinIO (با `AWS_ACCESS_KEY_ID` و `AWS_SECRET_ACCESS_KEY` همسان شود) |
| `AI_INTERNAL_TOKEN` | توکن احراز هویت داخلی بین `backend` و `ai-service` (حداقل ۶۴ کاراکتر Hex) |
| `AI_LLM_PROVIDER` | پیش‌فرض `local` (بدون ارسال داده به بیرون، مطابق تصمیم OD-04) |
| `GRAFANA_ADMIN_PASSWORD` | گذرواژه ورود مدیر به داشبورد Grafana |
| `BACKUP_ENCRYPTION_KEY` | کلید رمزنگاری پشتیبان‌های AES-256-CBC (حداقل ۳۲ کاراکتر) |

### ۲.۳. گام ۲ — استقرار گواهی TLS در Nginx
مطابق `infra/nginx/certs/README.md`، گواهی معتبر (Let's Encrypt یا PKI سازمانی) را در مسیر زیر قرار دهید:
- `infra/nginx/certs/fullchain.pem`
- `infra/nginx/certs/privkey.pem` (با مجوز `chmod 600`)

برای ساخت گواهی Self-Signed جهت آزمایش سریع در **Staging ایزوله**:

```bash
openssl req -x509 -nodes -days 365 -newkey rsa:4096 \
  -keyout infra/nginx/certs/privkey.pem \
  -out infra/nginx/certs/fullchain.pem \
  -subj "/C=IR/ST=Tehran/L=Tehran/O=HezarRoosta/CN=localhost"
chmod 600 infra/nginx/certs/privkey.pem
```

> [!NOTE]
> سرویس `hr-nginx` از تصویر `owasp/modsecurity-crs:4.7-nginx-alpine-202410100110` با `MODSEC_RULE_ENGINE=On` و `PARANOIA=2`، پروتکل‌های `TLSv1.2 TLSv1.3`، سقف آپلود `15m` و قوانین `infra/nginx/waf-rules.conf` استفاده می‌کند. مسیر `/ai/v1/` به‌صورت صریح در Nginx مسدود شده (`403`) تا دسترسی مستقیم خارجی به `ai-service` غیرممکن باشد.

### ۲.۴. گام ۳ — ساخت و اجرای کانتینرها

```bash
docker compose --env-file infra/.env -f infra/docker-compose.yml up -d --build
```

در صورتی که در محیط توسعه لینوکسی نیاز به دسترسی مستقیم به پورت‌های دیتابیس/مانیتورینگ روی `127.0.0.1` دارید (هرگز در Production استفاده نشود)، فایل `infra/docker-compose.dev.yml` را به‌صورت هم‌زمان اعمال کنید:

```bash
docker compose --env-file infra/.env -f infra/docker-compose.yml -f infra/docker-compose.dev.yml up -d --build
```

پورت‌های محلی اضافه در `docker-compose.dev.yml`:
- PostgreSQL: `127.0.0.1:5432`
- Redis: `127.0.0.1:6379`
- MinIO API / Console: `127.0.0.1:9000` و `127.0.0.1:9001`
- Grafana: `127.0.0.1:3001` (داشبورد کانتینری پورت `3000`)
- Prometheus: `127.0.0.1:9090`

### ۲.۵. گام ۴ — اجرای Migration و مقداردهی اولیه پایگاه داده
پس از سالم شدن (`healthy`) سرویس `hr-postgres` و `hr-backend`:

```bash
# اجرای Migrationها (شامل جداول مکانی PostGIS در PostgreSQL)
docker compose --env-file infra/.env -f infra/docker-compose.yml exec backend php artisan migrate --force

# اختیاری و صرفاً در Staging: اجرای داده‌های نمایشی (is_demo = true)
docker compose --env-file infra/.env -f infra/docker-compose.yml exec backend php artisan db:seed --force

# بررسی وضعیت سلامت و زنجیره ممیزی
docker compose --env-file infra/.env -f infra/docker-compose.yml exec backend php artisan about
```

> [!WARNING]
> در محیط **Production**، اجرای `db:seed` با داده‌های `Demo` اکیداً ممنوع است؛ به‌جای آن فقط ساختار پایه (نقش‌ها، مجوزها، شاخص‌های امتیازدهی و کاربر مدیر اصلی با رمز عبور واقعی و MFA فعال) ایجاد شود.

### ۲.۶. گام ۵ — راستی‌آزمایی سلامت سرویس‌ها (Smoke Checks)

```bash
docker compose --env-file infra/.env -f infra/docker-compose.yml ps
curl -sk https://localhost/up
curl -sk https://localhost/api/v1/health
docker compose --env-file infra/.env -f infra/docker-compose.yml exec ai-service \
  python -c "import urllib.request; print(urllib.request.urlopen('http://127.0.0.1:8001/health').read().decode())"
```

---

## ۳. راهنمای نصب و اجرای لوکال ویندوز (Local Windows Dev Runbook)

مطابق فایل `OPEN_DECISIONS.md` (بندهای `ENV-01` تا `ENV-03`) و `README.md`، روی ایستگاه کاری ویندوزی که فاقد Docker Daemon و PostgreSQL نصب‌شده است، تمام لایه‌ها به‌صورت **بومی (Native)** روی ابزارهای تاییدشده میزبان اجرا می‌شوند:

### ۳.۱. پیش‌نیازهای نصب‌شده روی ویندوز
- **PHP:** نسخه `8.3` یا `8.4` (به همراه اکستنشن‌های `pdo_sqlite`, `sqlite3`, `mbstring`, `openssl`, `fileinfo`, `curl`)
- **Composer:** نسخه `2.10`
- **Node.js:** نسخه `22.x` و `npm`
- **Python:** نسخه `3.13`
- **Java & Android SDK:** JDK `17` و Android SDK (API 34–37؛ پروژه اندروید با `compileSdk = 36`, `targetSdk = 35`, `minSdk = 26` تنظیم شده است)
- **Git / OpenSSL / tar:** برای کنترل نسخه و اجرای اسکریپت‌های رمزنگاری پشتیبان (`C:\laragon\bin\git\usr\bin\openssl.exe` یا `openssl` در `PATH`)

### ۳.۲. راه‌اندازی هسته Backend (Laravel 11 + SQLite Spatial Abstraction)

```powershell
cd C:\Users\Asus\.gemini\antigravity\scratch\hezar-roosta-platform\backend

# ۱. نصب وابستگی‌ها (در صورت نبود vendor)
composer install

# ۲. کپی و پیکربندی محیط لوکال
Copy-Item .env.example .env -ErrorAction SilentlyContinue
php artisan key:generate

# ۳. ایجاد فایل SQLite در صورت نبود و اجرای Migration + Seeder آزمایشی
if (-not (Test-Path .\database\database.sqlite)) { New-Item -ItemType File .\database\database.sqlite }
php artisan migrate:fresh --seed

# ۴. اجرای آزمون‌های خودکار PHPUnit
php artisan test

# ۵. اجرای سرور توسعه روی پورت 8000
php artisan serve --host=127.0.0.1 --port=8000
```

**نکات مهم پیکربندی در `backend\.env.example`:**
- `DB_CONNECTION=sqlite` (به‌علت `ENV-02` از لایه انتزاعی مکانی با ستون‌های `lat/lng` + `geojson` و محاسبه دقیق Haversine/BoundingBox استفاده می‌شود)
- `AI_SERVICE_URL=http://localhost:8001/ai/v1`
- `GOVERNANCE_HOLDING_BUDGET_THRESHOLD_RIAL=5000000000` (آستانه تصویب OD-02)
- `MFA_OTP_DRIVER=log` (در محیط لوکال، کد OTP در `backend\storage\logs\laravel.log` ثبت می‌شود)
- `SLA_URGENT_HOURS=24`, `SLA_NORMAL_HOURS=72`, `SLA_SUGGESTION_HOURS=168` (OD-03)

### ۳.۳. راه‌اندازی سرویس هوشمندسازی و Secure RAG (`ai-service`)

```powershell
cd C:\Users\Asus\.gemini\antigravity\scratch\hezar-roosta-platform\ai-service

# در صورت نبود محیط مجازی، ایجاد .venv با Python 3.13:
# python -m venv .venv
# .\.venv\Scripts\pip.exe install -r requirements.txt

Copy-Item .env.example .env -ErrorAction SilentlyContinue

# اجرای آزمون‌های امنیتی و تحلیلی Pytest
.\.venv\Scripts\python.exe -m pytest -v

# اجرای سرویس FastAPI روی پورت 8001
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001
```

**بررسی سلامت لوکال:** آدرس `http://127.0.0.1:8001/health` و متریک‌های Prometheus در `http://127.0.0.1:8001/metrics`. در تنظیمات پیش‌فرض `ai-service/.env.example` مقدار `AI_EXTERNAL_LLM_ENABLED=false` است تا هیچ داده‌ای به مدل زبانی بیرونی ارسال نشود.

### ۳.۴. راه‌اندازی رابط کاربری وب (`frontend`)
> [!NOTE]
> در لحظه تدوین این نسخه از سند، زیرساخت داکرسازی فرانت‌اند (`infra/docker/frontend.Dockerfile` و Reverse Proxy در `infra/nginx/default.conf` روی پورت `3000`) و قرارداد کامل API تعریف شده‌اند و پیاده‌سازی صفحات Next.js در پوشه `frontend/` به‌عنوان گام بعدی چرخه تحویل انجام و به این راهنما متصل می‌شود.

پس از استقرار سورس Next.js در `frontend/`:

```powershell
cd C:\Users\Asus\.gemini\antigravity\scratch\hezar-roosta-platform\frontend
npm install
npm run build
npm run dev -- --port 3000
```

در فایل `frontend/.env.local` مقادیر زیر تنظیم می‌شوند:
- `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1`
- `NEXT_PUBLIC_TILE_SERVER_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png` (یا سرور نقشه بومی مطابق OD-05)

### ۳.۵. ساخت و آزمون اپلیکیشن میدانی اندروید (`android`)

```powershell
cd C:\Users\Asus\.gemini\antigravity\scratch\hezar-roosta-platform\android

# اجرای آزمون‌های واحد (Unit Tests + Robolectric + Room/Sync/Security)
.\gradlew.bat testDebugUnitTest

# ساخت APK آزمایشی (Debug)
.\gradlew.bat assembleDebug
```

**نکات پیکربندی Android (`android/app/build.gradle.kts`):**
- در حالت Debug مقدار `BuildConfig.API_BASE_URL` برابر با `"http://10.0.2.2:8000/api/v1"` است که از داخل **Android Emulator** مستقیماً به سرور `127.0.0.1:8000` روی ویندوز متصل می‌شود.
- برای بیلد `release`، مقدار `TLS_PIN_HOST` (`api.hezarroosta.ir`) و `TLS_PIN_SHA256` باید با اثرانگشت گواهی واقعی TLS جایگزین شوند و امضای Keystore واقعی اعمال گردد.

---

## ۴. ماتریس خلاصه پورت‌ها و مسیرهای سرویس

| سرویس | پورت Staging/Prod (داخلی/خارجی) | پورت لوکال ویندوز | مسیر سلامت (`/health`) |
|---|---|---|---|
| **Nginx Reverse Proxy + WAF** | `80` / `443` (عمومی)، `8080` (داخلی) | — | `http://127.0.0.1:8080/nginx-health` |
| **Next.js Frontend & Portal** | `3000` (داخلی `edge_net`/`app_net`) | `3000` | `http://127.0.0.1:3000/` |
| **Laravel 11 Backend API** | `9000` (PHP-FPM داخلی) | `8000` | `/api/v1/health` و `/up` |
| **FastAPI AI & Secure RAG** | `8001` (داخلی `app_net`، مسدود در Nginx) | `8001` | `http://127.0.0.1:8001/health` |
| **PostgreSQL + PostGIS** | `5432` (فقط `data_net`) | SQLite بومی (`ENV-02`) | `pg_isready` |
| **Redis 7** | `6379` (فقط `data_net`) | `6379` (یا `database` driver) | `redis-cli ping` |
| **MinIO Object Storage** | `9000` (API) / `9001` (Console) در `data_net` | `backend/storage/app` | `/minio/health/live` |
| **Prometheus / Grafana / Loki** | `9090` / `3000` / `3100` در `mgmt_net` | — | `/-/healthy` / `/api/health` / `/ready` |
