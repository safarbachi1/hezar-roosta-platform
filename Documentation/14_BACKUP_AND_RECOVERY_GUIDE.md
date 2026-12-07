# دستورالعمل پشتیبان‌گیری، رمزنگاری و بازیابی (Backup & Disaster Recovery Guide)

**شناسه سند:** `DOC-14`  
**نسخه:** ۱.۰  
**مرجع اسکریپت‌ها:** `infra/scripts/backup.sh`، `infra/scripts/restore.sh`، `infra/scripts/backup.ps1`، `infra/scripts/restore.ps1`، `infra/scripts/test-backup-restore.ps1`  
**استاندارد پایه:** استراتژی ۳-۲-۱، OWASP ASVS 5.0 (V11 Cryptography & V14 Data Protection)

---

## ۱. استراتژی پشتیبان‌گیری ۳-۲-۱ و اهداف RPO / RTO

سامانه «طرح هزار روستا» برای تضمین تداوم کسب‌وکار و حفاظت در برابر حوادث فنی، خطای انسانی و باج‌افزار از الگوی **۳-۲-۱** استفاده می‌کند:
- **۳ نسخه از داده:** داده اصلی فعال (`hr-postgres` + `hr-minio` یا SQLite/Storage) + نسخه پشتیبان روی سرور/دیسک پشتیبان محلی + نسخه پشتیبان در مخزن آبجکت/خارج از سایت.
- **۲ نوع رسانه ذخیره‌سازی مجزا:** دیسک محلی سرور (`/var/backups/hezar-roosta` یا `infra/backups/`) و سطل مجزای MinIO/S3 (`hezar-roosta-backups`).
- **۱ نسخه خارج از سایت (Offsite / Air-Gapped):** انتقال دوره‌ای فایل‌های `.tar.gz.enc` و `.tar.gz.enc.sha256` به سرور یا رسانه ذخیره‌سازی مجزا در موقعیت فیزیکی دیگر.

### اهداف بازیابی (RPO / RTO)

| سناریوی حادثه | هدف نقطه بازیابی (**RPO**) | هدف زمان بازیابی (**RTO**) | مکانیزم پشتیبان |
|---|---|---|---|
| **محیط Production (PostgreSQL + MinIO)** | حداکثر **۲۴ ساعت** (قابل کاهش به ۱ ساعت با WAL Archiving) | حداکثر **۲ ساعت** | `backup.sh --mode postgres` (Cron شبانه) + آپلود به سطل `hezar-roosta-backups` |
| **محیط Staging / لوکال (SQLite + Storage)** | حداکثر **۲۴ ساعت** | حداکثر **۳۰ دقیقه** | `backup.ps1 -Mode sqlite` / `backup.sh --mode sqlite` |
| **نگهداری (Retention Policy)** | — | — | نگهداری **۳۰ روز** (`RETENTION_DAYS=30`) به‌طور خودکار در اسکریپت‌ها |

---

## ۲. مشخصات فنی رمزنگاری و یکپارچگی (AES-256-CBC + PBKDF2 + SHA-256)

تمام اسکریپت‌های پشتیبان‌گیری (ویندوز و لینوکس) ساختار رمزنگاری و راستی‌آزمایی یکسانی را اجرا می‌کنند:

1. **Snapshot سازگار پایگاه داده:**
   - در حالت `postgres`: اجرای `pg_dump -Fc` (فرمت فشرده Custom) از داخل کانتینر `hr-postgres` به همراه همگام‌سازی سطل خصوصی MinIO (`hezar-roosta-private`) یا مسیر Storage محلی.
   - در حالت `sqlite`: در صورت فعال بودن حالت `WAL` (`-wal`/`-shm`)، استفاده از API آنلاین SQLite (`.backup` در لینوکس یا `sqlite3.connect().backup()` در پایتون) برای جلوگیری از Corrupt شدن تراکنش‌های در حال انجام.
2. **چک‌سام داخلی (`checksums.sha256` + `manifest.json`):** پیش از فشرده‌سازی، هش `SHA-256` تمام فایل‌های `db/` و `storage/` محاسبه و همراه با متادیتا در `manifest.json` ذخیره می‌شود.
3. **فشرده‌سازی و رمزنگاری استاندارد:**
   - فشرده‌سازی با `tar -czf payload.tar.gz`
   - رمزنگاری با OpenSSL: الگوریتم **`aes-256-cbc`**، مشتق‌سازی کلید **`pbkdf2`** با **`100,000` تکرار** و Salt تصادفی (`-salt`).
   - **امنیت کلید:** کلید رمزنگاری هرگز از طریق آرگومان خط فرمان (CLI Args) به `openssl` داده نمی‌شود تا در لیست پردازش‌ها (`ps`) افشا نشود؛ بلکه از طریق متغیر محیطی (`-pass env:BACKUP_ENCRYPTION_KEY` یا `env:HR_BACKUP_PASS`) منتقل می‌گردد (حداقل طول مجاز ۱۲ کاراکتر؛ توصیه‌شده در Production حداقل ۳۲ کاراکتر).
4. **فایل چک‌سام بیرونی (`.sha256` Sidecar):** فایل `hezar-roosta-<mode>-<UTC_TIMESTAMP>.tar.gz.enc.sha256` کنار آرشیو ساخته می‌شود تا در زمان بازیابی، **پیش از رمزگشایی** هرگونه دستکاری یا خرابی فایل فوراً شناسایی و رد شود.

---

## ۳. دستورالعمل اجرا در محیط‌های مختلف

### ۳.۱. لینوکس / Staging / Production (`backup.sh` و `restore.sh`)

**پشتیبان‌گیری (حالت PostgreSQL + MinIO):**

```bash
export BACKUP_ENCRYPTION_KEY="your-strong-min-32-char-passphrase"
./infra/scripts/backup.sh \
  --mode postgres \
  --output-dir /var/backups/hezar-roosta \
  --prom-textfile /var/lib/node_exporter/textfile_collector/hezar_backup.prom
```

**بازیابی و راستی‌آزمایی (حالت PostgreSQL):**

```bash
export BACKUP_ENCRYPTION_KEY="your-strong-min-32-char-passphrase"
./infra/scripts/restore.sh \
  --file /var/backups/hezar-roosta/hezar-roosta-postgres-YYYYMMDDTHHMMSSZ.tar.gz.enc \
  --mode postgres \
  --target-storage /opt/hezar-roosta-platform/backend/storage/app
```

*(توضیح: اسکریپت `restore.sh` ابتدا چک‌سام `.sha256` بیرونی را بررسی می‌کند، سپس رمزگشایی و استخراج کرده، تمام فایل‌ها را با `checksums.sha256` داخلی تطبیق می‌دهد و در نهایت `pg_restore --clean --if-exists --no-owner` را اجرا می‌نماید.)*

### ۳.۲. ویندوز / لوکال (`backup.ps1` و `restore.ps1`)

**پشتیبان‌گیری (حالت SQLite + Storage محلی):**

```powershell
$env:BACKUP_ENCRYPTION_KEY = "your-strong-min-32-char-passphrase"
.\infra\scripts\backup.ps1 -Mode sqlite
```

**بازیابی و راستی‌آزمایی (حالت SQLite):**

```powershell
$env:BACKUP_ENCRYPTION_KEY = "your-strong-min-32-char-passphrase"
.\infra\scripts\restore.ps1 `
  -BackupFile .\infra\backups\hezar-roosta-sqlite-YYYYMMDDTHHMMSSZ.tar.gz.enc `
  -Mode sqlite `
  -TargetDbPath .\backend\database\database.sqlite `
  -TargetStoragePath .\backend\storage\app
```

*(نکته امنیتی بازیابی: اسکریپت‌های `restore.ps1` و `restore.sh` در حالت SQLite پیش از جایگزینی فایل هدف، یک نسخه احتیاطی با پسوند `.pre-restore.bak` از دیتابیس فعلی نگه می‌دارند و پس از کپی فایل بازیابی‌شده، مجدداً `SHA-256` را در مسیر مقصد تطبیق می‌دهند.)*

---

## ۴. زمان‌بندی خودکار و پایش سلامت Backup

### ۴.۱. تنظیم Cron شبانه در سرور لینوکس (ساعت ۰۲:۳۰ بامداد)

```cron
30 2 * * * root BACKUP_ENCRYPTION_KEY="$(cat /etc/hezar-roosta/backup.key)" /opt/hezar-roosta-platform/infra/scripts/backup.sh --mode postgres --output-dir /var/backups/hezar-roosta --prom-textfile /var/lib/node_exporter/textfile_collector/hezar_backup.prom >> /var/log/hezar-backup.log 2>&1
```

### ۴.۲. پایش در Prometheus و Grafana
اسکریپت `backup.sh` با تنظیم `--prom-textfile` دو متریک زیر را تولید می‌کند که در پنل **Encrypted Backup Health** داشبورد Grafana و قانون هشدار `BackupJobFailed` در `infra/monitoring/alerts.yml` پایش می‌شوند:
- `hezar_backup_status`: مقدار `1` برای موفق و `0` برای خطا
- `hezar_backup_last_success_timestamp_seconds`: زمان Unix آخرین پشتیبان‌گیری موفق (در صورت گذشت بیش از **۲۶ ساعت / ۹۳٬۶۰۰ ثانیه**، هشدار `critical` صادر می‌شود)

---

## ۵. گزارش آزمون واقعی چرخه پشتیبان‌گیری و بازیابی (`test-backup-restore.ps1`)

برای اطمینان از صحت رمزنگاری، جلوگیری از دستکاری (Tamper Rejection) و برابری ۱۰۰٪ بیت‌به‌بیت داده‌ها پس از بازیابی، اسکریپت خودکار `infra/scripts/test-backup-restore.ps1` روی محیط میزبان اجرا و راستی‌آزمایی شد.

### مراحل اجراشده در اسکریپت آزمون
1. ایجاد پایگاه داده SQLite آزمایشی حاوی رکوردهای فارسی UTF-8 و مختصات جغرافیایی روستاها (`روستای نمونه بهاران` و `روستای ساحلی بندر`) به‌همراه فایل متنی محرمانه و فایل دودویی نمونه در Storage.
2. محاسبه هش `SHA-256` تمام فایل‌های مبدأ پیش از پشتیبان‌گیری.
3. اجرای `backup.ps1 -Mode sqlite` و بررسی تولید فایل `.tar.gz.enc` و `.sha256` و تایید هدر رمزنگاری `Salted__` (OpenSSL AES-256-CBC).
4. **آزمون منفی دستکاری (Tamper Detection):** تغییر یک بایت از کپی آرشیو رمزنگاری‌شده و ارسال آن به `restore.ps1`؛ اسکریپت پیش از رمزگشایی خطای تطبیق SHA-256 صادر کرده و فایل مخدوش را رد کرد.
5. اجرای `restore.ps1` به مسیر مقصد تمیز و بررسی برابری ۱۰۰٪ `SHA-256` پس از بازیابی، همراه با اجرای `PRAGMA integrity_check` و خواندن رکوردهای فارسی از دیتابیس بازیابی‌شده.

### خروجی واقعی مشاهده‌شده از اجرای `test-backup-restore.ps1`

```text
=== 1. Creating sample SQLite DB & private storage files ===
Pre-backup DB SHA-256   : 4c8f21b4bec5df16d69ff39a1f9de945abb061ad2a3f69289241135b8de2a2a2
Pre-backup Doc SHA-256  : 7254b675b9f9a4be68e17ecad2714ea1e3c149506d72a4263392c92eda1da2df
Pre-backup Photo SHA-256: 6b569c0cf89f1262c6813a53e2c326cf8554c64ce4146170b2a5bdc20ebf7177
=== 2. Running encrypted backup (backup.ps1) ===
Encrypted backup artifact: ...\hezar-roosta-sqlite-20261207T081612Z.tar.gz.enc
Encryption header verified: OpenSSL AES-256-CBC (Salted__)
=== 3. Negative tamper-detection test ===
Tamper detection verified: corrupted archive rejected before decryption.
=== 4. Running verified restore (restore.ps1) ===
Restore output: RESTORE_VERIFIED_OK (3 files verified)
Post-restore DB SHA-256   : 4c8f21b4bec5df16d69ff39a1f9de945abb061ad2a3f69289241135b8de2a2a2
Post-restore Doc SHA-256  : 7254b675b9f9a4be68e17ecad2714ea1e3c149506d72a4263392c92eda1da2df
Post-restore Photo SHA-256: 6b569c0cf89f1262c6813a53e2c326cf8554c64ce4146170b2a5bdc20ebf7177
SQLite integrity=ok, rows=2, sample=روستای نمونه بهاران
=== ALL BACKUP & RESTORE TESTS PASSED (100% SHA-256 MATCH) ===
```

---

## ۶. دستورالعمل رزمایش دوره‌ای بازیابی (DR Drill)
- **تناوب پیشنهادی:** ماهانه در محیط Staging ایزوله.
- **گام‌ها:** انتخاب تصادفی یکی از فایل‌های پشتیبان هفته گذشته، بازیابی روی محیط Staging با `restore.sh`، بررسی `AuditLogger::verifyChain()` پس از بازیابی، تایید در دسترس بودن فایل‌های Storage/MinIO و ثبت تاریخ و نتیجه رزمایش در گزارش عملیات زیرساخت.
