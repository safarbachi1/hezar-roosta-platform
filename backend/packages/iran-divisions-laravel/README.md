# بسته Laravel تقسیمات کشوری ایران

**نام بسته:** `iran-geo/laravel-divisions`  
**نسخه بسته:** `1.0.0`  
**داده پایه:** `Hameds/IranCountryDivisions`، سال ۱۴۰۴، نگارش ۳  
**سازگاری هدف:** Laravel 10 تا 13، PHP 8.1 به بالا (نسخه Laravel مقصد ممکن است حداقل PHP بالاتری الزام کند)

این بسته، داده‌های تقسیمات کشوری را از استان تا آبادی در دیتابیس Laravel وارد می‌کند و API مشترک برای وب‌سایت، اپلیکیشن، فروشگاه، سامانه رزرو و GIS ارائه می‌دهد.

> **داده ۱۰۵ هزار رکوردی داخل ZIP کپی نشده است.** برای جلوگیری از توزیع نسخه قدیمی یا ناقص، دستور واردسازی CSV نسخه‌دار را مستقیماً از مخزن اصلی دریافت می‌کند، SHA-256 آن را ثبت می‌کند و پیش از درج، تعداد رکوردها را با آمار مورد انتظار نسخه ۱۴۰۴ کنترل می‌کند. امکان واردسازی آفلاین با فایل CSV محلی نیز وجود دارد.

---

## ۱. ساختار تقسیمات و کد انواع

| `division_type` | نوع | والد مستقیم |
|---:|---|---|
| 0 | کشور | — |
| 1 | استان | کشور |
| 2 | شهرستان | استان |
| 3 | بخش | شهرستان |
| 4 | دهستان | بخش |
| 5 | شهر | بخش |
| 6 | آبادی | دهستان |
| 7 | منطقه شهری | شهر |

**مهم:** `division_type` عمق درخت نیست. برای مثال منطقه شهری با نوع ۷ زیرمجموعه شهر با نوع ۵ است. عمق و مسیر واقعی باید از رابطه `parent_id` به دست آید.

آمار نسخه ۱۴۰۴:

| نوع | تعداد |
|---|---:|
| کشور | ۱ |
| استان | ۳۱ |
| شهرستان | ۴۸۴ |
| بخش | ۱٬۱۹۳ |
| دهستان | ۲٬۷۷۷ |
| شهر واقعی | ۱٬۴۸۱ |
| آبادی | ۹۹٬۳۱۷ |
| منطقه شهری | ۱۹۱ |
| **جمع** | **۱۰۵٬۴۷۵** |

«آبادی» الزاماً معادل «روستا» نیست؛ آبادی ممکن است ده، مزرعه، مکان یا معدن باشد. در UI می‌توانید عنوان عمومی «آبادی / روستا» نشان دهید و در تحلیل‌های رسمی نوع منبع را حفظ کنید.

---

## ۲. نصب محلی در پروژه Laravel

این ZIP یک پکیج Composer محلی است و برای نصب نیازی به انتشار در Packagist ندارد.

### Windows PowerShell

فرض کنید فایل ZIP را در ریشه پروژه Laravel قرار داده‌اید:

```powershell
New-Item -ItemType Directory -Force .\packages | Out-Null
Expand-Archive .\iran-divisions-laravel.zip -DestinationPath .\packages -Force
```

ساختار مورد انتظار:

```text
your-laravel-project/
├── app/
├── packages/
│   └── iran-divisions-laravel/
│       ├── composer.json
│       ├── src/
│       ├── database/
│       └── ...
├── composer.json
└── artisan
```

اگر فایل ZIP را در پوشه دیگری استخراج کرده‌اید، مسیر `url` را در تنظیمات Composer مطابق مسیر واقعی تغییر دهید.

در `composer.json` پروژه Laravel، بخش `repositories` را اضافه کنید:

```json
{
  "repositories": [
    {
      "type": "path",
      "url": "packages/iran-divisions-laravel",
      "options": {
        "symlink": true
      }
    }
  ]
}
```

سپس اجرا کنید:

```bash
composer require iran-geo/laravel-divisions:^1.0
```

اگر پروژه از قبل بخش `repositories` دارد، فقط ورودی جدید را به آرایه موجود اضافه کنید؛ کل آرایه را جایگزین نکنید.

### انتشار تنظیمات و ساخت جدول‌ها

```bash
php artisan vendor:publish --tag=iran-divisions-config
php artisan migrate
```

Provider با قابلیت Auto Discovery در Composer ثبت می‌شود. Migrationهای پکیج نیز به صورت خودکار بارگذاری می‌شوند.

---

## ۳. دریافت و واردسازی کامل داده‌ها

### دریافت خودکار نسخه ۱۴۰۴

```bash
php artisan iran-divisions:import --year=1404
```

این فرمان:

1. فایل CSV را از مخزن اصلی دریافت می‌کند.
2. فایل را در `storage/app/iran-divisions/1404/iran.csv` ذخیره می‌کند.
3. سرستون‌ها، شناسه‌ها و نوع تقسیمات را کنترل می‌کند.
4. تعداد رکوردهای هر نوع را با آمار نسخه ۱۴۰۴ مقایسه می‌کند.
5. رکوردها را به صورت chunk وارد می‌کند؛ کل CSV در حافظه بارگذاری نمی‌شود.
6. شناسه داخلی والدها را پس از درج همه رکوردها حل می‌کند.
7. SHA-256، تعدادها، نسخه منبع و زمان واردسازی را ثبت می‌کند.
8. کش نسخه واردشده را نامعتبر می‌کند.

اجرای مجدد فرمان باعث تکثیر رکوردها نمی‌شود؛ کلید یکتای `(source_year, source_id)` مبنای Upsert است.

### اعتبارسنجی بدون تغییر دیتابیس

```bash
php artisan iran-divisions:import --year=1404 --dry-run
```

### دریافت دوباره فایل از منبع

```bash
php artisan iran-divisions:import --year=1404 --refresh
```

### واردسازی آفلاین از CSV

```bash
php artisan iran-divisions:import --year=1404 --file="D:\data\iran.csv"
```

فایل باید خروجی CSV همان مخزن و دارای ستون‌های زیر باشد:

```text
Id,ParentCountryDivisionId,Name,Code,DivisionType
```

### استفاده از Seeder

```bash
php artisan db:seed --class="IranGeo\LaravelDivisions\Database\Seeders\IranDivisionsSeeder"
```

Seeder همان فرآیند دریافت، اعتبارسنجی و واردسازی را اجرا می‌کند.

---

## ۴. جداول دیتابیس

### `iran_divisions`

| فیلد | کاربرد |
|---|---|
| `id` | شناسه داخلی دیتابیس؛ مناسب Foreign Key سایت |
| `source_year` | سال نسخه داده |
| `source_id` | شناسه ردیف در فایل منبع |
| `parent_source_id` | شناسه والد در فایل منبع |
| `parent_id` | شناسه داخلی والد در دیتابیس |
| `name` | نام اصلی فارسی |
| `normalized_name` | نام استاندارد برای جست‌وجو |
| `code` | کد مرکز آمار به صورت رشته |
| `division_type` | نوع تقسیمات از ۰ تا ۷ |
| `is_active` | وضعیت رکورد در همان نسخه |

کدها از نوع رشته ذخیره می‌شوند تا صفرهای ابتدایی از بین نروند.

### `iran_division_aliases`

برای نگهداری نام‌های جایگزین، نام محلی، نام قدیمی و املای رایج.

### `iran_division_imports`

برای نگهداری تاریخچه وضعیت واردسازی، نسخه منبع، تعداد رکوردها، SHA-256 و خطاهای احتمالی.

**نکته کلیدی:** برای اتصال جدول اقامتگاه به موقعیت، از `iran_divisions.id` استفاده کنید، نه `source_id`. شناسه داخلی را برای داده‌های خودتان نگه دارید؛ شناسه منبع ممکن است در نسخه‌های سالانه تغییر کند.

---

## ۵. APIهای آماده

پیشوند پیش‌فرض:

`/api/v1/geo`

| متد | Endpoint | کاربرد |
|---|---|---|
| GET | `/provinces` | فهرست استان‌ها |
| GET | `/search?q=...` | جست‌وجوی نام |
| GET | `/meta` | نسخه، تعداد و وضعیت داده |
| GET | `/{id}` | جزئیات یک محدوده |
| GET | `/{id}/children` | زیرمجموعه‌های مستقیم |
| GET | `/{id}/path` | مسیر از کشور تا محدوده |
| GET | `/{id}/descendants` | همه زیرمجموعه‌ها تا سقف تعیین‌شده |

تمام endpointها پارامتر اختیاری `year` را می‌پذیرند.

### نمونه درخواست‌ها

```http
GET /api/v1/geo/provinces
GET /api/v1/geo/search?q=لاهیجان&type=5
GET /api/v1/geo/123/children
GET /api/v1/geo/123/children?types=4,5
GET /api/v1/geo/123/path
GET /api/v1/geo/123/descendants?types=6&limit=5000
GET /api/v1/geo/meta
```

`types` کد نوع تقسیمات است. برای مثال:

- `types=5`: شهرها
- `types=6`: آبادی‌ها
- `types=7`: مناطق شهری
- `types=5,7`: شهرها و مناطق شهری

در پاسخ `children` از صفحه‌بندی استفاده شده است:

```http
GET /api/v1/geo/123/children?per_page=100&page=1
```

حداکثر `per_page` برابر ۱۰۰۰ است. جست‌وجو حداکثر ۱۰۰ نتیجه برمی‌گرداند. خروجی descendants نیز سقف ۱۰٬۰۰۰ رکورد دارد تا پاسخ‌های بسیار حجیم به API تحمیل نشوند.

### نمونه پاسخ یک رکورد

```json
{
  "data": {
    "id": 125,
    "source_id": 125,
    "parent_id": 17,
    "name": "نمونه",
    "code": "0012",
    "division_type": 5,
    "type_label": "شهر",
    "source_year": 1404,
    "has_children": false
  }
}
```

شناسه‌ها و نام بالا صرفاً نمونه نمایشی هستند.

---

## ۶. استفاده در Laravel

```php
use IranGeo\LaravelDivisions\Enums\DivisionType;
use IranGeo\LaravelDivisions\Models\IranDivision;
use IranGeo\LaravelDivisions\Services\IranDivisionService;

$service = app(IranDivisionService::class);

// استان‌ها
$provinces = $service->provinces();

// شهرستان‌های یک استان (با شناسه داخلی استان)
$counties = $service->children($provinceId, [DivisionType::COUNTY->value]);

// شهرهای واقعی؛ مناطق شهری در این فهرست نیستند
$cities = $service->cities();

// جست‌وجوی فارسی
$results = $service->search('لاهیجان', [DivisionType::CITY->value]);

// مسیر کامل یک آبادی یا شهر
$path = $service->path($divisionId);

// آبادی‌های یک دهستان
$villages = $service->villages($ruralDistrictId);

// مناطق شهری یک شهر
$urbanZones = $service->urbanZones($cityId);
```

### استفاده مستقیم از Eloquent

```php
$province = IranDivision::query()
    ->where('source_year', 1404)
    ->where('division_type', 1)
    ->where('name', 'گیلان')
    ->firstOrFail();

$counties = $province->children()
    ->where('division_type', 2)
    ->get();
```

---

## ۷. جست‌وجوی فارسی

کلاس `PersianNormalizer` برای ساخت `normalized_name` و جست‌وجوی ورودی کاربر استفاده می‌شود.

موارد پوشش‌داده‌شده:

- یکسان‌سازی `ي` و `ی`
- یکسان‌سازی `ك` و `ک`
- تبدیل ارقام فارسی و عربی به لاتین
- حذف اعراب و کشیده
- یکسان‌سازی فاصله‌ها
- نادیده گرفتن نیم‌فاصله در کلید جست‌وجو

نام اصلی (`name`) دست‌نخورده برای نمایش نگهداری می‌شود. نرمال‌سازی فقط برای جست‌وجو است و جایگزین نام منبع نیست. جست‌وجوی API علاوه بر نام اصلی، جدول `iran_division_aliases` را نیز بررسی می‌کند.

برای افزودن نام جایگزین:

```php
use IranGeo\LaravelDivisions\Models\IranDivisionAlias;
use IranGeo\LaravelDivisions\Support\PersianNormalizer;

$alias = 'نام محلی';
IranDivisionAlias::create([
    'division_id' => $divisionId,
    'alias' => $alias,
    'normalized_alias' => PersianNormalizer::normalize($alias),
    'source' => 'manual',
]);
```

---

## ۸. نمونه منطق انتخاب موقعیت برای رزرو اقامتگاه

### اقامتگاه شهری

```text
استان
  └── شهرستان
       └── بخش
            └── شهر
                 └── منطقه شهری (اختیاری)
```

### اقامتگاه روستایی

```text
استان
  └── شهرستان
       └── بخش
            └── دهستان
                 └── آبادی
```

روستا زیرمجموعه مستقیم شهر نیست. مسیر روستایی از دهستان به آبادی می‌رسد. همچنین «شهرستان» و «شهر» دو نوع متفاوت‌اند و نباید در فرم یا URL با هم اشتباه شوند.

### پیشنهاد ذخیره موقعیت اقامتگاه

در جدول اقامتگاه خودتان، یک ستون مانند زیر اضافه کنید:

```php
$table->foreignId('geo_division_id')
    ->nullable()
    ->constrained('iran_divisions')
    ->nullOnDelete();

$table->decimal('latitude', 10, 7)->nullable();
$table->decimal('longitude', 10, 7)->nullable();
```

اگر یک اقامتگاه به «روستا» یا «شهر» متصل است، `geo_division_id` باید به همان رکورد موقعیت نهایی اشاره کند. مختصات باید از GPS، نقشه یا داده مکانی معتبر گرفته شوند؛ دیتاست تقسیمات به تنهایی مختصات اقامتگاه یا هندسه مرزها را فراهم نمی‌کند.

---

## ۹. استفاده در React یا سایر Frontendها

هر Frontend می‌تواند از API استفاده کند. نمونه ساده دریافت استان‌ها:

```ts
type Division = {
  id: number;
  name: string;
  code: string | null;
  division_type: number;
  parent_id: number | null;
  has_children: boolean | null;
};

const response = await fetch('/api/v1/geo/provinces');
const payload = await response.json();

const provinces: Division[] = payload.data;
```

نمونه دریافت فرزندان یک محدوده:

```ts
async function getChildren(parentId: number, types?: number[]) {
  const params = new URLSearchParams();

  if (types?.length) {
    params.set('types', types.join(','));
  }

  params.set('per_page', '100');

  const response = await fetch(
    `/api/v1/geo/${parentId}/children?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error('دریافت اطلاعات موقعیت ناموفق بود');
  }

  return response.json();
}
```

برای فرم‌های چندمرحله‌ای، فقط فرزندان گزینه انتخاب‌شده را بارگذاری کنید؛ کل آبادی‌ها را یک‌باره به مرورگر نفرستید.

---

## ۱۰. کنترل‌های امنیتی و عملیاتی

- endpointها فقط GET هستند و داده تقسیمات را از طریق API تغییر نمی‌دهند.
- فرمان واردسازی فقط از CLI اجرا می‌شود.
- ورودی‌های API اعتبارسنجی و سقف تعداد خروجی دارند.
- نام اصلی و کد منبع حفظ می‌شود.
- جست‌وجو از فیلد نرمال‌شده استفاده می‌کند.
- کش با تغییر نسخه داده invalidation می‌شود.
- واردسازی به صورت chunk انجام می‌شود.
- برای اجرای مجدد، Upsert استفاده می‌شود.
- جدول‌های قدیمی پروژه پاک یا جایگزین نمی‌شوند.

**توجه:** پیش از واردسازی روی محیط Production، ابتدا Migration و `--dry-run` را روی محیط Staging اجرا کنید و از دیتابیس نسخه پشتیبان بگیرید.

---

## ۱۱. محدودیت‌های داده

این مخزن، مرجع تقسیمات اداری و ارتباط والد/فرزند است؛ موارد زیر در آن به صورت کامل ارائه نمی‌شوند:

- مختصات دقیق تمام روستاها و شهرها
- پلیگون و مرز جغرافیایی استان‌ها و شهرستان‌ها
- نام انگلیسی رسمی تمام سکونتگاه‌ها
- جمعیت به‌روز هر آبادی
- کد پستی
- آدرس خیابان و پلاک

برای نقشه و تحلیل مکانی باید لایه‌های GIS معتبر را جداگانه اضافه کنید.

---

## ۱۲. منبع و نسخه

- مخزن اصلی: https://github.com/Hameds/IranCountryDivisions
- فایل CSV سال ۱۴۰۴: https://github.com/Hameds/IranCountryDivisions/blob/main/data/1404/iran.csv
- راهنمای پروژه: https://github.com/Hameds/IranCountryDivisions
- مجوز مخزن منبع: MIT
- سال مرجع این بسته: ۱۴۰۴
- نگارش داده منبع: ۳.۰.۰

برای واردسازی آفلاین، فایل CSV را از مخزن دانلود کنید و مسیر آن را به گزینه `--file` بدهید.

---

## ۱۳. تست

برای اجرای تست‌های خود پکیج، از داخل پوشه `packages/iran-divisions-laravel` اجرا کنید (این وابستگی‌های توسعه، جزو نیازمندی‌های پروژه مصرف‌کننده نیستند):

```bash
composer install
vendor/bin/phpunit
```

تست‌های موجود، نرمال‌سازی حروف و ارقام فارسی و جداسازی نوع «شهر» از «منطقه شهری» را بررسی می‌کنند.

برای کنترل مسیرهای API:

```bash
php artisan route:list --path=api/v1/geo
```

برای کنترل داده پس از واردسازی:

```bash
php artisan iran-divisions:import --year=1404 --dry-run
```

