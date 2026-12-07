# فرهنگ داده‌ها (Data Dictionary) — سامانه جامع «طرح هزار روستا»

**نسخه سند:** ۱.۰  
**مرجع استاندارد:** `AGENTS.md` (بند ۴)، اسلاید ۲ و ۱۳ ارائه مرجع معماری، استاندارد مکانی `WGS 84 (SRID 4326)`

---

## ۱. استاندارد حاکمیت داده و متادیتای الزامی

### ۱.۱. سطوح طبقه‌بندی داده (`classification`)
| سطح طبقه‌بندی | کد انگلیسی | مصادیق در سامانه | سیاست دسترسی و انتشار |
|---|---|---|---|
| **عمومی** | `public` | نام روستا، استان/شهرستان، مختصات عمومی روستا، عنوان عمومی طرح منتشرشده، درصد پیشرفت کل، وضعیت طرح | قابل نمایش در درگاه عمومی (`/api/v1/public/*`) صرفاً با **Allowlist صریح** و قابل استفاده در Public AI |
| **داخلی** | `internal` | امتیاز تفصیلی شاخص‌های روستا، ظرفیت‌های بخشی، گزارش‌های پیشرفت روزانه، تیکت‌های پشتیبانی، نظرات کارشناسی | محدود به کاربران احراز هویت‌شده مطابق RBAC + ABAC (استان/شرکت/روستا/پروژه) |
| **محرمانه** | `confidential` | بودجه تفصیلی، هزینه‌کرد و انحراف مالی، اسناد قراردادی، PII کاربران/مجریان (کد ملی، موبایل، ایمیل)، گزارش‌های مغایرت حساس، Audit Log، توکن‌ها | ممنوع در خروجی عمومی؛ نیازمند مجوز صریح نقش+ABAC؛ ناشناس‌سازی اجباری پیش از خروج به LLM بیرونی |

### ۱.۲. فیلدهای متادیتای استاندارد حاکمیت داده
مطابق بند ۴ سند `AGENTS.md`، تمام رکوردهای تحلیلی و شناسنامه‌ای مهم دارای فیلدهای زیر هستند:
- `data_source` (`VARCHAR(150)`): مرجع تولید داده (مثلاً «مرکز آمار»، «بازدید میدانی راهبر»، «گزارش جهاد کشاورزی»، «سامانه هواشناسی»).
- `recorded_at` (`TIMESTAMPTZ` / `DATETIME UTC`): زمان واقعی ثبت یا مشاهده داده در استاندارد ISO 8601 UTC.
- `recorded_by` (`BIGINT FK -> users.id`): شناسه کاربر ثبت‌کننده یا ویرایشگر مسئول.
- `measurement_unit` (`VARCHAR(50)`): واحد اندازه‌گیری صریح (مانند `IRR`، `person`، `hectare`، `percent`، `liter_per_sec`، `ton_per_year`).
- `geo_scope` (`VARCHAR(100)`): دامنه مکانی داده (مانند `village:1042`، `county:215`، `province:07`).
- `classification` (`ENUM('public','internal','confidential')`): سطح طبقه‌بندی امنیتی رکورد.
- `validation_status` (`ENUM('draft','pending_review','verified','rejected')`): وضعیت اعتبارسنجی کیفیت داده.
- `is_demo` (`BOOLEAN`): نشانگر داده‌های آزمایشی تولیدشده توسط Seederها (`true` در داده‌های نمونه، `false` در داده‌های واقعی بهره‌برداری).

---

## ۲. استاندارد داده‌های مکانی (GIS — SRID 4326)

| محیط اجرا | ستون/نوع در پایگاه داده | قواعد اعتبارسنجی مختصات | خروجی استاندارد API |
|---|---|---|---|
| **Production / Staging (PostgreSQL + PostGIS)** | `location geometry(Point, 4326)` و در لایه مرزی `boundary geometry(MultiPolygon, 4326)` با ایندکس `GIST` | طول جغرافیایی (`lng`) بین `44.0` تا `63.5` و عرض جغرافیایی (`lat`) بین `25.0` تا `39.8` (محدوده جغرافیایی ایران) | GeoJSON `FeatureCollection` مطابق RFC 7946 (`[lng, lat]`) |
| **Local Dev (SQLite Spatial Abstraction - ENV-02)** | `latitude DECIMAL(10,7)`، `longitude DECIMAL(10,7)` و `geojson TEXT` | اعتبارسنجی یکسان در لایه Request/Repository + محاسبه Haversine و Bounding Box | خروجی JSON/GeoJSON کاملاً یکسان با محیط PostGIS |

---

## ۳. فرهنگ تفصیلی جداول و فیلدها

### ۳.۱. حوزه هویت، سازمان و جغرافیا (`IAM`)

#### جدول `organizations`
| نام فیلد | نوع (PostgreSQL / SQLite) | Null | طبقه‌بندی | منبع / واحد | توضیح |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL PK` / `INTEGER PK` | خیر | `internal` | سیستمی / شناسه | کلید اصلی سازمان |
| `code` | `VARCHAR(40) UNIQUE` | خیر | `public` | هلدینگ / کد | کد یکتای سازمان (مثلاً `HOLDING`, `AGRI-01`) |
| `name` | `VARCHAR(180)` | خیر | `public` | هلدینگ / متن | نام رسمی هلدینگ یا شرکت تابعه |
| `type` | `VARCHAR(20)` | خیر | `public` | سیستمی | `holding` یا `subsidiary` |
| `sector` | `VARCHAR(30)` | خیر | `public` | سیستمی | `governance`، `agriculture`، `livestock`، `fisheries`، `tourism` |
| `is_active` | `BOOLEAN DEFAULT true` | خیر | `internal` | مدیر هلدینگ | وضعیت فعال‌بودن شرکت در سامانه |
| `is_demo` | `BOOLEAN DEFAULT false` | خیر | `internal` | Seeder | برچسب داده آزمایشی |

#### جدول `users`
| نام فیلد | نوع (PostgreSQL / SQLite) | Null | طبقه‌بندی | منبع / واحد | توضیح |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `internal` | سیستمی | کلید اصلی کاربر |
| `organization_id` | `BIGINT FK -> organizations.id` | بله | `internal` | ادمین | شرکت یا هلدینگ متبوع |
| `full_name` | `VARCHAR(150)` | خیر | `confidential` | کاربر / ادمین | نام و نام خانوادگی (PII — در خروجی عمومی حذف می‌شود) |
| `email` | `VARCHAR(180) UNIQUE` | خیر | `confidential` | کاربر / ادمین | نشانی ایمیل سازمانی (PII) |
| `mobile` | `VARCHAR(20) UNIQUE` | بله | `confidential` | کاربر / ادمین | شماره همراه برای OTP و اعلان (PII) |
| `password_hash` | `VARCHAR(255)` | خیر | `confidential` | سیستمی | هش رمز عبور با الگوریتم **Argon2id** (هرگز در API بازگردانده نمی‌شود) |
| `mfa_enabled` | `BOOLEAN DEFAULT false` | خیر | `confidential` | کاربر / سیاست | وضعیت فعال‌سازی احراز هویت چندعاملی |
| `mfa_secret_enc` | `TEXT` | بله | `confidential` | سیستمی | کلید TOTP رمزنگاری‌شده با AES-256-GCM (`APP_KEY`) |
| `is_active` | `BOOLEAN DEFAULT true` | خیر | `internal` | ادمین | غیرفعال‌سازی آنی دسترسی در صورت جدایی کارمند |
| `last_login_at` | `TIMESTAMPTZ` | بله | `internal` | سیستمی (UTC) | زمان آخرین ورود موفق |

#### جدول `user_role_assignments`
| نام فیلد | نوع | Null | طبقه‌بندی | توضیح |
|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `internal` | شناسه تخصیص نقش |
| `user_id` | `BIGINT FK -> users.id` | خیر | `confidential` | کاربر هدف |
| `role_id` | `BIGINT FK -> roles.id` | خیر | `internal` | نقش تخصیص‌داده‌شده |
| `organization_id` | `BIGINT FK` | بله | `internal` | دامنه ABAC شرکت (`company_id`) |
| `province_id` | `BIGINT FK` | بله | `internal` | دامنه ABAC استان (`province_id`) |
| `village_id` | `BIGINT FK` | بله | `internal` | دامنه ABAC روستا (`village_id`) |
| `project_id` | `BIGINT FK` | بله | `internal` | دامنه ABAC پروژه (`project_id`) |
| `is_active` | `BOOLEAN DEFAULT true` | خیر | `internal` | وضعیت اعتبار تخصیص |

---

### ۳.۲. حوزه روستاها و امتیازدهی (`Villages & GIS`)

#### جدول `villages`
| نام فیلد | نوع (PostgreSQL / SQLite) | Null | طبقه‌بندی | منبع / واحد | توضیح |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `public` | سیستمی | شناسه یکتای روستا |
| `province_id` | `BIGINT FK -> provinces.id` | خیر | `public` | تقسیمات کشوری | استان محل استقرار |
| `county_id` | `BIGINT FK -> counties.id` | خیر | `public` | تقسیمات کشوری | شهرستان محل استقرار |
| `national_code` | `VARCHAR(30) UNIQUE` | خیر | `public` | مرکز آمار / کد | کد ملی آبادی |
| `name` | `VARCHAR(150)` | خیر | `public` | تقسیمات کشوری | نام رسمی روستا |
| `location` | `geometry(Point, 4326)` / `lat,lng` | خیر | `public` | نقشه / درجه (WGS84) | مختصات مرکز روستا در سیستم مرجع SRID 4326 |
| `population` | `INTEGER` | خیر | `public` | سرشماری / نفر | جمعیت کل روستا |
| `active_workforce` | `INTEGER` | خیر | `internal` | ارزیابی محلی / نفر | نیروی کار فعال در دسترس |
| `composite_score` | `DECIMAL(6,2)` | خیر | `internal` | موتور امتیازدهی / امتیاز ۰-۱۰۰ | امتیاز کل وزنی محاسبه‌شده بر اساس شاخص‌های فعال |
| `selection_status` | `VARCHAR(30)` | خیر | `internal` | هلدینگ | `candidate`, `shortlisted`, `selected`, `excluded` |
| `classification` | `VARCHAR(20)` | خیر | `internal` | حاکمیت داده | سطح طبقه‌بندی پرونده (`public` / `internal` / `confidential`) |
| `data_source` | `VARCHAR(150)` | خیر | `internal` | حاکمیت داده | منبع آخرین به‌روزرسانی شناسنامه |
| `recorded_at` | `TIMESTAMPTZ` | خیر | `internal` | حاکمیت داده (UTC) | زمان ثبت داده |
| `recorded_by` | `BIGINT FK -> users.id` | خیر | `internal` | حاکمیت داده | کاربر ثبت‌کننده |
| `validation_status` | `VARCHAR(30)` | خیر | `internal` | ناظر / کارشناس | `draft`, `pending_review`, `verified`, `rejected` |
| `record_version` | `INTEGER DEFAULT 1` | خیر | `internal` | سیستمی | شماره نسخه برای کنترل تعارض Sync |
| `is_demo` | `BOOLEAN DEFAULT false` | خیر | `public` | Seeder | نشانگر داده آزمایشی |

#### جدول `scoring_criteria`
| نام فیلد | نوع | Null | طبقه‌بندی | واحد | توضیح |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `internal` | - | کلید معیار |
| `code` | `VARCHAR(50) UNIQUE` | خیر | `internal` | - | کد معیار (مانند `WATER_SOIL`, `SECTOR_CAPACITY`) |
| `title_fa` | `VARCHAR(150)` | خیر | `internal` | - | عنوان فارسی شاخص |
| `weight_pct` | `DECIMAL(5,2)` | خیر | `internal` | درصد (`%`) | وزن شاخص (مجموع شاخص‌های فعال = ۱۰۰٪، قابل تنظیم طبق OD-01) |
| `formula_config` | `JSONB` / `TEXT` | خیر | `internal` | پیکربندی | بازه نرمال‌سازی (`min`, `max`, نوع تابع خطی/پله‌ای) |
| `is_active` | `BOOLEAN` | خیر | `internal` | - | وضعیت فعال‌بودن در محاسبه فعلی |

---

### ۳.۳. حوزه عملیات، پروژه‌ها و نظارت (`Projects`)

#### جدول `projects`
| نام فیلد | نوع | Null | طبقه‌بندی | منبع / واحد | توضیح |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `public` | سیستمی | شناسه پروژه |
| `project_code` | `VARCHAR(40) UNIQUE` | خیر | `public` | سیستمی | کد یکتای پروژه (مثلاً `PRJ-1405-001`) |
| `organization_id` | `BIGINT FK -> organizations.id` | خیر | `public` | شرکت متقاضی | شرکت تابعه مجری/مالک طرح |
| `village_id` | `BIGINT FK -> villages.id` | خیر | `public` | پرونده روستا | روستای میزبان طرح |
| `title` | `VARCHAR(200)` | خیر | `public` | شرکت تابعه | عنوان رسمی پروژه |
| `sector` | `VARCHAR(30)` | خیر | `public` | شرکت تابعه | `agriculture`, `livestock`, `fisheries`, `tourism` |
| `approved_budget_irr` | `DECIMAL(18,0)` | خیر | `confidential` | تصویب‌کننده / ریال | بودجه مصوب (ممنوع در خروجی `/api/v1/public/*`) |
| `spent_budget_irr` | `DECIMAL(18,0)` | خیر | `confidential` | گزارش مالی / ریال | مجموع هزینه‌کرد تأییدشده (ممنوع در خروجی عمومی) |
| `physical_progress_pct` | `DECIMAL(5,2)` | خیر | `public` | ناظر / درصد (`%`) | پیشرفت فیزیکی تجمعی تأییدشده (۰ تا ۱۰۰) |
| `status` | `VARCHAR(30)` | خیر | `public` | State Machine | وضعیت فعلی (`draft`, `submitted`, `under_review`, `approved`, `in_progress`, `paused`, `revision_requested`, `completed`, `rejected`) |
| `approval_tier` | `VARCHAR(20)` | خیر | `internal` | قاعده OD-02 | `company` (زیر آستانه) یا `holding` (بالای آستانه) |
| `classification` | `VARCHAR(20)` | خیر | `internal` | حاکمیت داده | پیش‌فرض `internal` (فیلدهای مالی `confidential`، فیلدهای Allowlist عمومی `public`) |
| `record_version` | `INTEGER DEFAULT 1` | خیر | `internal` | سیستمی | کنترل نسخه خوش‌بینانه |

#### جدول `project_reports`
| نام فیلد | نوع | Null | طبقه‌بندی | واحد | توضیح |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `internal` | - | شناسه گزارش |
| `project_id` | `BIGINT FK -> projects.id` | خیر | `internal` | - | پروژه مرتبط |
| `milestone_id` | `BIGINT FK -> project_milestones.id` | بله | `internal` | - | نقطه عطف مرتبط |
| `reporter_id` | `BIGINT FK -> users.id` | خیر | `confidential` | - | شناسه مجری یا راهبر ثبت‌کننده |
| `inspector_id` | `BIGINT FK -> users.id` | بله | `internal` | - | شناسه ناظر مستقل بازرس (اجباراً `inspector_id != reporter_id`) |
| `reported_progress_pct` | `DECIMAL(5,2)` | خیر | `internal` | درصد (`%`) | پیشرفت فیزیکی اعلامی مجری |
| `financial_spent_irr` | `DECIMAL(18,0)` | خیر | `confidential` | ریال | مبلغ هزینه‌کرد اعلامی در این گزارش |
| `gps_lat`, `gps_lng` | `DECIMAL(10,7)` | بله | `internal` | درجه (SRID 4326) | موقعیت جغرافیایی ثبت‌شده هنگام گزارش میدانی |
| `inspection_status` | `VARCHAR(30)` | خیر | `internal` | - | `pending`, `approved`, `rejected`, `revision_requested` |
| `client_uuid` | `UUID UNIQUE` | بله | `internal` | - | شناسه یکتای تولیدشده در اپلیکیشن اندروید |
| `idempotency_key` | `VARCHAR(64)` | بله | `internal` | - | کلید جلوگیری از ثبت تکراری |
| `captured_at` | `TIMESTAMPTZ` | خیر | `internal` | UTC | زمان واقعی ثبت میدانی روی دستگاه یا وب |

---

### ۳.۴. حوزه اثربخشی، پشتیبانی، همگام‌سازی، ممیزی و AI

#### جدول `effectiveness_evaluations`
| نام فیلد | نوع | Null | طبقه‌بندی | واحد | توضیح |
|---|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `internal` | - | شناسه ارزیابی پیامد |
| `project_id` | `BIGINT FK -> projects.id` | خیر | `internal` | - | پروژه ارزیابی‌شده |
| `income_before_irr` | `DECIMAL(18,0)` | خیر | `confidential` | ریال/ماه | میانگین درآمد پیش از اجرای طرح |
| `income_after_irr` | `DECIMAL(18,0)` | خیر | `confidential` | ریال/ماه | میانگین درآمد پس از اجرای طرح |
| `jobs_created` | `INTEGER` | خیر | `public` | نفر-شغل | تعداد اشتغال پایدار ایجادشده |
| `continuity_score` | `DECIMAL(5,2)` | خیر | `internal` | امتیاز ۰-۱۰۰ | شاخص تداوم فعالیت اقتصادی پس از اتمام پروژه |
| `external_dependency_pct` | `DECIMAL(5,2)` | خیر | `internal` | درصد (`%`) | میزان وابستگی باقی‌مانده به حمایت بیرونی |
| `self_reliance_verdict` | `VARCHAR(30)` | خیر | `internal` | حکم کارشناس | `dependent`, `transitioning`, `self_reliant` |

#### جدول `public_feedback`
| نام فیلد | نوع | Null | طبقه‌بندی | توضیح |
|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `internal` | شناسه رکورد بازخورد |
| `tracking_code` | `VARCHAR(30) UNIQUE` | خیر | `public` | کد رهگیری شهروند (مثلاً `HR-1405-XXXX`) |
| `message_body` | `TEXT` | خیر | `internal` | متن بازخورد یا شکایت ارسالی شهروند |
| `ai_sentiment` | `VARCHAR(20)` | بله | `internal` | تحلیل احساس AI (`positive`, `neutral`, `negative`) |
| `ai_urgency` | `VARCHAR(20)` | بله | `internal` | فوریت پیشنهادی AI (`low`, `medium`, `high`, `critical`) |
| `public_status` | `VARCHAR(30)` | خیر | `public` | وضعیت قابل مشاهده با کد رهگیری (`received`, `under_review`, `forwarded`, `answered`, `closed`) |
| `public_response` | `TEXT` | بله | `public` | پاسخ رسمی منتشرشده برای شهروند (یادداشت‌های داخلی هرگز در این فیلد قرار نمی‌گیرند) |

#### جدول `audit_logs`
| نام فیلد | نوع | Null | طبقه‌بندی | توضیح |
|---|---|---|---|---|
| `id` | `BIGSERIAL PK` | خیر | `confidential` | شناسه متوالی لاگ ممیزی |
| `actor_id` | `BIGINT FK` | بله | `confidential` | کاربر انجام‌دهنده عملیات (در ورود ناموفق می‌تواند `NULL` باشد) |
| `action` | `VARCHAR(100)` | خیر | `confidential` | نام رویداد (مثلاً `project.approved`, `role.assigned`, `auth.failed`, `sync.conflict_resolved`) |
| `target_type` | `VARCHAR(100)` | بله | `confidential` | نام موجودیت هدف |
| `target_id` | `VARCHAR(64)` | بله | `confidential` | شناسه رکورد هدف |
| `old_values_redacted` | `JSONB` / `TEXT` | بله | `confidential` | مقادیر قبلی با حذف خودکار گذرواژه و کلیدهای محرمانه |
| `new_values_redacted` | `JSONB` / `TEXT` | بله | `confidential` | مقادیر جدید با حذف خودکار اسرار |
| `prev_hash` | `CHAR(64)` | خیر | `confidential` | هش SHA-256 رکورد قبلی (`0`x64 برای اولین رکورد) |
| `record_hash` | `CHAR(64)` | خیر | `confidential` | هش SHA-256 زنجیره‌ای رکورد فعلی برای کشف دست‌کاری |

---

## ۴. سیاست نگهداری، آرشیو و امحای امن داده

1. **سوابق ممیزی (`audit_logs`) و انتقال وضعیت (`project_transitions`):** نگهداری دائمی (حداقل ۷ سال) به‌صورت Append-Only و غیرقابل حذف.
2. **فایل‌های پیوست میدانی:** پس از مختومه شدن و اتمام دوره نگهداری پروژه، آرشیو رمزنگاری‌شده در ذخیره‌ساز سرد؛ فایل‌های قرنطینه‌شده (مشکوک به بدافزار) بلافاصله ایزوله و پس از بررسی امنیتی حذف امن می‌شوند.
3. **داده‌های کش محلی اندروید:** پس از اتمام مأموریت یا ابطال نشست کاربر، پاک‌سازی امن (`wipeLocalSessionAndCache`) از دیتابیس Room انجام می‌شود.
4. **پشتیبان‌های دیتابیس:** نگهداری وفق الگوی **3-2-1** به‌صورت رمزنگاری‌شده (AES-256 / GPG) و پاک‌سازی چرخشی پس از اتمام دوره نگهداری مصوب.
