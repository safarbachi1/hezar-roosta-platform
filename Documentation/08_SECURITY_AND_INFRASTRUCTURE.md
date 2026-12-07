# سند امنیت نرم‌افزار و زیرساخت — سامانه جامع «طرح هزار روستا»

**نسخه سند:** ۱.۰  
**استاندارد پایه:** OWASP ASVS 5.0.0 (L2 پایه + L3 اجزای پرریسک) و OWASP API Security Top 10 (2023)  
**مرجع زیرساخت:** اسلایدهای ۵، ۶، ۷، ۸، ۹، ۱۰ و ۱۱ ارائه مرجع معماری

---

## ۱. انطباق با OWASP ASVS 5.0.0 (L2 / L3)

| حوزه ASVS 5.0 | سطح هدف | کنترل‌های اجرایی در سامانه هزار روستا |
|---|---|---|
| **Architecture & Threat Modeling (V1)** | L2/L3 | تفکیک ماژولار، ایزوله‌سازی `ai-service`، طبقه‌بندی ۳سطحی داده، مدل تهدید STRIDE مستند |
| **Validation & Sanitization (V2)** | L2 | اعتبارسنجی Strict Schema در Laravel FormRequest و FastAPI Pydantic؛ اعتبارسنجی مختصات ایران و نوع/طول فیلدها |
| **Session & Authentication (V6/V7)** | L2/L3 | هش گذرواژه با **Argon2id**، اجبار **MFA** برای نقش‌های مدیریتی، انقضای توکن، ابطال فوری در خروج یا تعلیق کارمند |
| **Access Control (V8)** | L3 | موتور **RBAC + ABAC** سمت سرور (`company_id`, `province_id`, `village_id`, `project_id`)، تفکیک وظایف (SoD) |
| **File Handling (V5)** | L3 | بررسی Magic Bytes، Extension Allowlist، محدودیت حجم، تغییر نام UUID، ذخیره خارج از Web Root / MinIO خصوصی |
| **Cryptography (V11)** | L2 | TLS 1.2/1.3 در انتقال، AES-256 برای اسرار و Backup، Android Keystore برای کلید Room موبایل |
| **Logging & Error Handling (V16)** | L2/L3 | پاسخ خطای یکنواخت بدون افشای Stack Trace در Prod؛ **Immutable Hash-Chained Audit Log** |
| **Configuration & API (V13/V4)** | L2 | جداسازی Envهای Dev/Staging/Prod، نگهداری اسرار خارج از کد و Image، Rate Limiting و Idempotency |

---

## ۲. پوشش کامل OWASP API Security Top 10 (2023)

| ریسک OWASP API Top 10 | مصداق در طرح هزار روستا | کنترل پیاده‌سازی‌شده |
|---|---|---|
| **API1: Broken Object Level Authorization (BOLA)** | تغییر `{id}` پروژه یا روستا برای دسترسی به اطلاعات شرکت یا استان دیگر | فیلتر خودکار ABAC در Policy و Eloquent Scope؛ تست خودکار منفی BOLA |
| **API2: Broken Authentication** | حمله Brute-Force به ورود یا سوءاستفاده از نشست ابطال‌نشده | Rate Limit روی `/auth/login`، Argon2id، MFA، ابطال واقعی توکن‌ها |
| **API3: Broken Object Property Level Authorization** | افشای فیلدهای مالی (`approved_budget_irr`) در نقشه عمومی یا ویرایش غیرمجاز `status` | Allowlist صریح فیلدها در `PublicPortal` و FormRequest؛ جلوگیری از Mass Assignment |
| **API4: Unrestricted Resource Consumption** | ارسال درخواست‌های پیاپی به `/gis/analytics`، Export یا `/public/ai-ask` | Rate Limit چندسطحی در Nginx و Redis، سقف Pagination (`per_page <= 100`)، سقف اندازه فایل |
| **API5: Broken Function Level Authorization (BFLA)** | فراخوانی Endpointهای ناظر/هلدینگ توسط مجری یا راهبر | Middleware نقش‌محور + SoD (`reporter_id != inspector_id`) در تمام اکشن‌های مدیریتی |
| **API6: Unrestricted Access to Sensitive Business Flows** | ثبت تکراری گزارش یا دور زدن آستانه تصویب OD-02 | State Machine سمت سرور، `Idempotency-Key` اجباری، کنترل نسخه `record_version` |
| **API7: Server Side Request Forgery (SSRF)** | ارسال URL مخرب در فیلدها یا ابزارهای جستجوی خارجی | عدم واکشی URL دلخواه کاربر در سرور؛ کنترل Egress شبکه |
| **API8: Security Misconfiguration** | فعال‌بودن Debug Mode یا CORS باز (`*`) یا درگاه Swagger عمومی در Prod | `APP_DEBUG=false`، CORS محدود به دامنه مجاز، هدرهای امنیتی کامل در Nginx |
| **API9: Improper Inventory Management** | وجود Endpointهای نسخه‌بندی‌نشده یا آزمایشی فراموش‌شده | پیشوند یکپارچه `/api/v1` و مستندسازی در `API_CONTRACT_V1.md` و OpenAPI |
| **API10: Unsafe Consumption of APIs** | اعتماد کورکورانه به خروجی LLM بیرونی یا پیامک | اعتبارسنجی Schema پاسخ `ai-service`، Timeout و Circuit Breaker، جداسازی ابزارهای اجرایی از AI |

---

## ۳. کنترل‌های هویت، آپلود فایل و ممیزی تغییرناپذیر

### ۳.۱. احراز هویت و گذرواژه
- **الگوریتم هش:** `PASSWORD_ARGON2ID` با پارامترهای امن حافظه و تکرار در Laravel (`config/hashing.php`).
- **احراز هویت چندعاملی (MFA):** پشتیبانی از TOTP (Google/Microsoft Authenticator) و درایور OTP قابل تنظیم (OD-06) برای نقش‌های `holding_admin`، `holding_executive`، `company_ceo`، `provincial_rep` و `supervisor`.
- **چرخه نشست:** توکن‌های Sanctum با تاریخ انقضا، محدودیت نشست‌های هم‌زمان و ابطال فوری تمام توکن‌ها در لحظه غیرفعال‌سازی کاربر.

### ۳.۲. امنیت آپلود فایل (Upload Security)
تمام فایل‌های ارسالی در `/projects/{id}/reports` و تیکت‌ها باید از مراحل زیر عبور کنند:
1. **محدودیت حجم:** در Nginx (`client_max_body_size 15M`) و اعتبارسنجی Application (مثلاً حداکثر ۱۰ مگابایت برای هر فایل).
2. **Allowlist نوع و پسوند:** فقط `jpg`, `jpeg`, `png`, `webp`, `pdf` (فایل‌های اجرایی، اسکریپت، SVG و HTML اکیداً مسدود).
3. **بررسی Magic Bytes:** تطبیق امضای باینری واقعی فایل (`finfo_file`) با پسوند اعلامی؛ عدم اعتماد به هدر `Content-Type` کلاینت.
4. **تغییر نام و جداسازی مسیر:** ذخیره با نام `UUID` در سطل خصوصی MinIO/Storage خارج از `public/` Web Root؛ دانلود صرفاً از طریق Endpoint کنترل‌شده با چک مجوز ABAC و هدرهای `X-Content-Type-Options: nosniff` و `Content-Disposition: attachment`.
5. **ثبت Hash و اسکن:** محاسبه `sha256_hash` و عبور از اسکنر (یا صف Quarantine پیش از نمایش نهایی).

### ۳.۳. لاگ ممیزی تغییرناپذیر با Hash-Chaining
- حساب دیتابیس برنامه (`Runtime DB User`) فقط مجوز `INSERT` و `SELECT` روی جدول `audit_logs` دارد (فاقد `UPDATE` و `DELETE`).
- هر رکورد جدید با هش رکورد قبلی (`prev_hash`) ترکیب و `SHA-256` آن در `record_hash` ذخیره می‌شود.
- دستور یا Endpoint بررسی صحت زنجیره (`verify-audit-chain`) تمام رکوردها را پیمایش کرده و هرگونه گسست یا تغییر غیرمجاز را گزارش می‌دهد.

---

## ۴. سخت‌سازی شبکه، سرور و کانتینرها (`infra/`)

مطابق اسلایدهای ۸، ۹ و ۱۰ ارائه مرجع:
1. **محدودسازی پورت‌های عمومی:** فقط پورت `443` (HTTPS با TLS 1.2/1.3) روی اینترنت باز است؛ پورت `80` صرفاً ریدایرکت `301` به `443` انجام می‌دهد.
2. **مدیریت امن سرور:** دسترسی SSH منحصراً از طریق **VPN یا Bastion Host** و کلید SSH؛ ورود مستقیم با `root` مسدود است.
3. **تفکیک Subnet داده:** PostgreSQL، Redis و MinIO فاقد IP عمومی هستند و فقط از Subnet برنامه با حساب Runtime با حداقل مجوز (حساب Migration جداگانه) قابل دسترسی‌اند.
4. **WAF و Security Headers در Nginx:**
   - فعال‌سازی قوانین WAF (ابتدا Detection و سپس Block روی حملات SQLi/XSS/Path Traversal) و `limit_req_zone` برای Rate Limiting.
   - هدرهای اجباری: `Strict-Transport-Security`، `X-Frame-Options: DENY`، `X-Content-Type-Options: nosniff`، `Referrer-Policy: strict-origin-when-cross-origin` و `Content-Security-Policy` مناسب.
5. **Egress Filtering:** محدودسازی ترافیک خروجی سرورهای برنامه و AI صرفاً به مقاصد ثبت‌شده (مثلاً درگاه پیامک مجاز یا Tile Server تاییدشده).
6. **امنیت کانتینرها:** اجرای کانتینرها با کاربر **Non-root**، فایل‌های `.env` خارج از Docker Image و استفاده از `.env.example` در مخزن Git بدون هیچ Secret واقعی.

---

## ۵. امنیت چرخه CI/CD و دروازه انتشار (Release Gate)

```mermaid
flowchart LR
    C["1. Protected Branch & PR Review"] --> S1["2. SAST (PHPStan/Semgrep) & Secret Scan (Gitleaks)"]
    S1 --> S2["3. SCA (Composer/npm/pip Audit) & SBOM"]
    S2 --> B["4. Container Build (Non-root) & Image Scan (Trivy)"]
    B --> ST["5. Deploy to Staging + Unit/BOLA Tests + DAST (OWASP ZAP)"]
    ST --> G{"6. Release Gate"}
    G -->|"Critical/High Open OR Secret Leak OR BOLA Fail"| STOP["توقف اجباری انتشار"]
    G -->|"Zero Critical/High + Approval + Rollback Ready"| PROD["7. Production Deploy + Health Check"]
```

### قانون طلایی توقف انتشار (Release Gate Rule)
مطابق اسلاید ۵ و ۱۴ ارائه مرجع:
- وجود حتی **یک** آسیب‌پذیری `Critical` یا `High` باز، شکست در آزمون کنترل دسترسی (BOLA/SoD)، یا افشای Secret در کد/تاریخچه Git = **توقف خودکار انتشار**.
- شرط Go-Live نهایی: صفر آسیب‌پذیری بحرانی/بالا، آزمون مجدد موفق، تست عملی بازیابی Backup اثبات‌شده، پایش فعال و تأیید مالک کسب‌وکار.

---

## ۶. پایش، پاسخ به رخداد (IR) و بازیابی (DR 3-2-1)

1. **پایش زنده (`Prometheus + Grafana + Loki`):**
   - متریک‌های زیرساخت: CPU، RAM، Disk، اتصالات PostgreSQL، Backlog صف Redis.
   - متریک‌های کاربردی و امنیتی: نرخ خطاهای `4xx`/`5xx`، Latency، جهش ورودهای ناموفق (`401`) و خطاهای دسترسی (`403`)، خطای Sync آفلاین و شکست کارهای Backup.
2. **پاسخ به رخداد (Incident Response):**
   - کشف و ثبت رخداد -> تعیین شدت و مسئول -> مهار فوری (تعلیق حساب/ابطال توکن/مسدودسازی IP در WAF) -> رفع ریشه‌ای -> بازیابی امن -> گزارش پس از رخداد (Post-Mortem).
3. **پشتیبان‌گیری و تداوم کسب‌وکار (Disaster Recovery):**
   - پیروی از الگوی **3-2-1**: ۳ نسخه از داده، روی ۲ رسانه/محیط مجزا، حداقل ۱ نسخه رمزنگاری‌شده خارج از سرور اصلی (Off-site).
   - پشتیبانی از **Point-in-Time Recovery (PITR)** در PostgreSQL.
   - **تست دوره‌ای Restore:** داشتن فایل Backup کافی نیست؛ اسکریپت‌های `backup` و `restore` در `infra/` باید به‌صورت عملی تست و زمان واقعی بازیابی اندازه‌گیری شود.
