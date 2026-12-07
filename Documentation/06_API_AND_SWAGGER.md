# مستند API و راهنمای Swagger / OpenAPI — طرح هزار روستا

**نسخه سند:** ۱.۰  
**مرجع قرارداد اصلی:** [`API_CONTRACT_V1.md`](file:///C:/Users/Asus/.gemini/antigravity/scratch/hezar-roosta-platform/Documentation/API_CONTRACT_V1.md)  
**وضعیت OpenAPI در مخزن:** قرارداد متنی نسخه ۱ در `Documentation/API_CONTRACT_V1.md` تثبیت شده است. فایل تولیدی OpenAPI بک‌اند در مسیر هدف `backend/openapi/openapi.yaml` (و Endpoint پویا در `GET /api/v1/openapi.json` و رابط Swagger UI در `/api/documentation`) هم‌زمان با استقرار کد Laravel فعال و به‌روزرسانی می‌شود.

---

## ۱. استانداردهای طراحی و قرارداد ارتباطی

### ۱.۱. نشانی پایه (Base URLs)
- **Backend API (عمومی و مدیریتی):** `http://localhost:8000/api/v1` (در Production پشت Nginx HTTPS: `https://<domain>/api/v1`)
- **AI Service (داخلی / Internal Only):** `http://localhost:8001/ai/v1` — مصرف مستقیم از اینترنت مسدود است؛ کلاینت‌ها فقط از طریق Backend Proxy (`/api/v1/ai/*` یا `/api/v1/public/ai-ask`) به آن متصل می‌شوند.

### ۱.۲. هدرهای الزامی درخواست
| هدر | الزامی بودن | توضیح |
|---|---|---|
| `Accept` | الزامی | مقدار `application/json` |
| `Content-Type` | در `POST`/`PUT`/`PATCH` | `application/json` یا `multipart/form-data` (برای آپلود پیوست) |
| `Authorization` | مسیرهای غیرعمومی | `Bearer <sanctum_token>` |
| `Idempotency-Key` | الزامی در Sync و عملیات تغییر وضعیت حساس | شناسه `UUID v4` تولیدشده توسط کلاینت برای جلوگیری از ثبت تکراری |

### ۱.۳. ساختار یکپارچه پاسخ JSON

**پاسخ موفق (`2xx`):**
```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "per_page": 20,
    "total": 100,
    "is_demo": true
  }
}
```

**پاسخ خطا (`4xx` / `5xx`):**
```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN_SCOPE",
    "message": "شما مجوز دسترسی به داده‌های این شرکت یا استان را ندارید.",
    "details": {}
  }
}
```

### ۱.۴. فهرست کدهای خطای استاندارد
| HTTP Status | `error.code` | شرح کاربرد |
|---|---|---|
| `401` | `UNAUTHENTICATED` | توکن نامعتبر، منقضی یا کاربر غیرفعال‌شده |
| `403` | `MFA_REQUIRED` | کاربر دارای نقش حساس است و تأیید مرحله دوم (MFA) انجام نشده |
| `403` | `FORBIDDEN_SCOPE` | نقض محدوده ABAC (شرکت، استان، روستا یا پروژه خارج از مجوز) |
| `403` | `SOD_VIOLATION` | نقض تفکیک وظایف (مثلاً تلاش مجری برای تأیید گزارش خود) |
| `409` | `VERSION_CONFLICT` | عدم تطابق `expected_version` با `record_version` فعلی سرور |
| `409` | `IDEMPOTENCY_CONFLICT` | ارسال `Idempotency-Key` تکراری با بدنه متفاوت |
| `422` | `VALIDATION_ERROR` | خطای اعتبارسنجی فیلدهای ورودی یا وضعیت نامعتبر فایل آپلودی |
| `422` | `INVALID_STATE_TRANSITION` | تغییر وضعیت غیرمجاز در State Machine پروژه |
| `422` | `PROMPT_INJECTION_BLOCKED` | مسدودسازی ورودی مشکوک به Prompt Injection در مسیر AI |
| `429` | `RATE_LIMIT_EXCEEDED` | عبور از سقف نرخ مجاز درخواست در Nginx/API |

---

## ۲. راهنمای دسته‌بندی Endpointهای Backend (`/api/v1`)

### ۲.۱. احراز هویت و مدیریت هویت (`Auth & IAM`)
| Method | Endpoint | نقش‌های مجاز | توضیح کلیدی |
|---|---|---|---|
| `POST` | `/auth/login` | عمومی (Rate-limited) | ورود با ایمیل/نام کاربری و گذرواژه؛ بازگردانی `mfa_required` یا توکن |
| `POST` | `/auth/mfa/verify` | نیمه‌احرازشده | تایید کد TOTP یا OTP (طبق OD-06) و صدور توکن کامل |
| `POST` | `/auth/logout` | احرازشده | ابطال واقعی توکن فعلی در پایگاه داده و ثبت Audit Log |
| `GET` | `/auth/me` | احرازشده | پروفایل کاربر، نقش‌ها، محدوده ABAC و تفویض اختیارهای فعال |
| `GET` | `/iam/organizations` | احرازشده (Scoped) | فهرست هلدینگ و شرکت‌های تابعه (OD-07) |
| `GET` | `/iam/provinces` | احرازشده / داخلی | فهرست استان‌ها و شهرستان‌های کشور |
| `GET`/`POST`/`PUT` | `/iam/roles`, `/iam/roles/{id}` | `holding_admin` | مدیریت نقش‌ها و مجوزها |
| `GET`/`POST`/`PUT` | `/iam/users`, `/iam/users/{id}/assignments` | `holding_admin` | مدیریت کاربران، تخصیص محدوده ABAC و تفویض اختیار |
| `GET` | `/iam/audit-logs` | `holding_admin`, `supervisor` (خواندنی) | مشاهده گزارش ممیزی تغییرناپذیر + وضعیت صحت زنجیره Hash |

### ۲.۲. روستاها و موتور امتیازدهی (`Villages`)
| Method | Endpoint | توضیح و فیلترها |
|---|---|---|
| `GET` | `/villages` | فهرست روستاها با فیلترهای `province_id`, `county`, `sector`, `min_score`, `status`, `q` (فیلترشده با ABAC) |
| `POST`/`GET`/`PUT` | `/villages`, `/villages/{id}` | ایجاد/مشاهده/ویرایش شناسنامه روستا با متادیتای کامل و مختصات SRID 4326 |
| `GET`/`PUT` | `/villages/scoring-criteria` | مشاهده یا ویرایش اوزان و فرمول شاخص‌های انتخاب روستا (OD-01؛ ویرایش فقط `holding_admin`) |
| `POST` | `/villages/{id}/recalculate-score` | محاسبه مجدد امتیاز روستا بر اساس معیارهای فعال |
| `POST` | `/villages/{id}/reviews` | ثبت نظر کارشناسی/میدانی نماینده استان، راهبر یا کارشناس |

### ۲.۳. عملیات و پروژه‌ها (`Projects`)
| Method | Endpoint | توضیح و قواعد |
|---|---|---|
| `GET`/`POST` | `/projects` | فهرست و ثبت پیشنهاد طرح شرکت تابعه (`company_id`, `province_id`, `village_id`, `sector`, `status`) |
| `GET`/`PUT` | `/projects/{id}` | جزئیات کامل و ویرایش طرح در وضعیت مجاز (با کنترل `expected_version`) |
| `POST` | `/projects/{id}/transition` | تغییر وضعیت چرخه طرح (`submit`, `approve`, `reject`, `start`, `pause`, `resume`, `request_revision`, `complete`) با اعمال آستانه OD-02 و `Idempotency-Key` |
| `GET`/`POST`/`PUT` | `/projects/{id}/milestones`, `/milestones/{id}` | مدیریت نقاط عطف و بودجه تخصیص‌یافته هر مرحله |
| `GET`/`POST` | `/projects/{id}/reports` | مشاهده و ثبت گزارش پیشرفت روزانه/دوره‌ای + هزینه‌کرد + GPS + پیوست فایل |
| `POST` | `/reports/{id}/inspect` | تأیید، رد یا درخواست اصلاحیه توسط ناظر مستقل (**کنترل اجباری SoD**) |
| `POST`/`PATCH` | `/projects/{id}/discrepancies`, `/discrepancies/{id}` | ثبت و پیگیری مغایرت (اجبار داشتن `assignee_id` و `due_date`) |
| `POST` | `/projects/{id}/ai-evaluate` | فراخوانی سرویس AI برای تحلیل تناسب طرح با پرونده روستا و ذخیره نسخه‌بندی‌شده |

### ۲.۴. سامانه اطلاعات مکانی (`GIS`)
| Method | Endpoint | توضیح |
|---|---|---|
| `GET` | `/gis/layers` | خروجی GeoJSON `FeatureCollection` روستاها و پروژه‌ها (با حذف خودکار فیلدهای مالی برای نقش‌های غیرمجاز) |
| `GET` | `/gis/analytics/density` | داده‌های تراکم و خوشه‌بندی استانی و بخشی |
| `GET` | `/gis/analytics/compare` | مقایسه شاخص‌های دو استان یا دو شهرستان |

### ۲.۵. اثربخشی و پایداری (`Effectiveness`)
| Method | Endpoint | توضیح |
|---|---|---|
| `GET` | `/projects/{id}/effectiveness` | مشاهده خط مبنا و تاریخچه ارزیابی‌های اثربخشی پروژه |
| `POST` | `/projects/{id}/effectiveness/baseline` | ثبت خط مبنای پیش از اجرا |
| `POST` | `/projects/{id}/effectiveness/evaluations` | ثبت ارزیابی پیامد (`income_before`, `income_after`, `jobs_created`, `continuity_score`, `external_dependency_pct`, `self_reliance_verdict`) |
| `GET` | `/analytics/effectiveness-summary` | تحلیل مقایسه خروجی در برابر پیامد در سطح شرکت و هلدینگ |

### ۲.۶. پشتیبانی و تیکتینگ (`Support`)
| Method | Endpoint | توضیح |
|---|---|---|
| `GET`/`POST`/`GET` | `/tickets`, `/tickets/{id}` | مدیریت تیکت‌ها |
| `POST` | `/tickets/{id}/assign` | ارجاع به شرکت/کاربر به همراه مهلت SLA (مطابق OD-03) |
| `POST` | `/tickets/{id}/messages` | ثبت پیام یا یادداشت داخلی |
| `PATCH` | `/tickets/{id}/status` | به‌روزرسانی وضعیت تیکت |
| `GET`/`POST` | `/notifications`, `/notifications/{id}/read` | دریافت اعلان‌ها و ثبت خوانده‌شدن |
| `GET` | `/tickets/metrics/sla` | گزارش نرخ رعایت و تأخیر SLA |

### ۲.۷. همگام‌سازی آفلاین اندروید (`Sync`)
| Method | Endpoint | توضیح |
|---|---|---|
| `GET` | `/sync/bootstrap` | دریافت بسته کاری تخصیص‌یافته برای کار آفلاین (روستاها، پروژه‌ها، نقاط عطف، معیارها) |
| `POST` | `/sync/push` | ارسال دسته‌ای تغییرات آفلاین با `client_uuid`, `expected_version`, `Idempotency-Key` -> خروجی `synced`, `duplicate_ignored`, `conflicts` |
| `GET`/`POST` | `/sync/conflicts`, `/sync/conflicts/{id}/resolve` | مشاهده و حل تعارض‌های نسخه توسط ناظر/مدیر مجاز |

### ۲.۸. گزارش‌گیری و درگاه عمومی (`Reporting` & `PublicPortal`)
| Method | Endpoint | توضیح |
|---|---|---|
| `GET` | `/reports/dashboard` | شاخص‌های KPI متناسب با نقش کاربر |
| `GET` | `/reports/export` | خروجی فیلترشده (`type=projects|villages|effectiveness`, `format=csv|json`) |
| `GET` | `/public/overview` | آمار کلان غیرمحرمانه برای صفحه اول درگاه مردم |
| `GET` | `/public/map` | نقشه GeoJSON عمومی (**Allowlist صریح**: بدون بودجه، قرارداد، یا PII) |
| `GET` | `/public/villages`, `/public/projects` | فهرست و جزئیات عمومی روستاها و پروژه‌ها |
| `POST`/`GET` | `/public/feedback`, `/public/feedback/{tracking_code}` | ثبت شکایت/پیشنهاد مردمی و پیگیری با کد رهگیری `HR-1405-XXXX` |
| `POST` | `/public/ai-ask` | پرسش‌وپاسخ هوشمند محدود به اسناد `public` |

### ۲.۹. دروازه AI در Backend و سرویس داخلی `ai-service` (`:8001`)
- در Backend (Proxy): `POST /api/v1/ai/assistant/query` و `POST /api/v1/ai/anomalies/scan`
- در `ai-service` (`/ai/v1/*`):
  - `GET /health`
  - `POST /ai/v1/evaluate-project`
  - `POST /ai/v1/rag/query`
  - `POST /ai/v1/detect-discrepancy`
  - `POST /ai/v1/analyze-feedback`
  - `POST /ai/v1/summarize-executive`

---

## ۳. نمونه قرارداد تبادل داده (Request / Response Examples)

### ۳.۱. همگام‌سازی آفلاین (`POST /api/v1/sync/push`)
**درخواست:**
```http
POST /api/v1/sync/push HTTP/1.1
Authorization: Bearer <token>
Idempotency-Key: 9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d
Content-Type: application/json
```
```json
{
  "items": [
    {
      "client_uuid": "c8f2b1e0-44a2-4a62-8c9a-1f90f53c1101",
      "entity_type": "project_report",
      "entity_id": null,
      "expected_version": 3,
      "gps_lat": 33.4871234,
      "gps_lng": 48.3558123,
      "captured_at": "2026-12-07T06:30:00Z",
      "payload": {
        "project_id": 12,
        "milestone_id": 45,
        "summary": "تکمیل اسکلت و پوشش گلخانه بخش شرقی",
        "reported_progress_pct": 65.0,
        "financial_spent_irr": 420000000
      }
    }
  ]
}
```
**پاسخ موفق (دارای یک مورد همگام‌شده و بدون بازنویسی خاموش):**
```json
{
  "success": true,
  "data": {
    "synced": [
      {
        "client_uuid": "c8f2b1e0-44a2-4a62-8c9a-1f90f53c1101",
        "server_entity_id": 208,
        "new_version": 4
      }
    ],
    "duplicate_ignored": [],
    "conflicts": []
  },
  "meta": {
    "processed_count": 1
  }
}
```

---

## ۴. راهنمای کار با Swagger / OpenAPI و همگام‌سازی قراردادها

1. **تولید و انتشار مستند تعاملی:** در سرویس Laravel از بسته استاندارد تولید OpenAPI (نظیر `dedoc/scramble` یا `darkaonline/l5-swagger` مبتنی بر OpenAPI 3.1) استفاده می‌شود تا مشخصات تمام Routeها، Schemaهای Request/Response و Security Scheme (`bearerAuth` + `Idempotency-Key`) به‌صورت خودکار تولید شود.
2. **مسیرهای دسترسی استاندارد Swagger در محیط توسعه/Staging:**
   - رابط گرافیکی Swagger UI: `http://localhost:8000/docs/api` (یا `/api/documentation`)
   - فایل ماشینی OpenAPI JSON/YAML: `http://localhost:8000/docs/api.json` و خروجی ایستا در `backend/openapi/openapi.yaml`
3. **کنترل دسترسی Swagger در Production:** در محیط Production، رابط تعاملی Swagger UI یا پشت VPN/IP مجاز (`Management Zone`) قرار می‌گیرد یا غیرفعال می‌شود تا سطح شناسایی (Reconnaissance) برای مهاجمان بیرونی افزایش نیابد.
4. **قانون قرارداد بین تیم‌ها:** هر تغییر در پارامترها یا خروجی Endpointها ابتدا در `Documentation/API_CONTRACT_V1.md` و فایل OpenAPI ثبت شده و سپس در `frontend/` و `android/` اعمال می‌شود.
