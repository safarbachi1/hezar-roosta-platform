# زیرساخت، امنیت و پایداری سامانه «طرح هزار روستا» (`infra/`)

این پوشه پیکربندی کامل استقرار کانتینری، Reverse Proxy امن با WAF/Rate Limiting، پایش متمرکز (Prometheus/Grafana/Loki)، خط لوله CI/CD و پشتیبان‌گیری رمزنگاری‌شده را فراهم می‌کند.

## ۱. تفکیک شبکه‌های Docker (Zero-Trust Segmentation)
- **`edge_net`**: شبکه بیرونی صرفاً بین `nginx` و `frontend`.
- **`app_net` (`internal: true`)**: شبکه داخلی بین `nginx`، `frontend`، `backend`، `queue-worker` و `ai-service`.
- **`data_net` (`internal: true`)**: شبکه کاملاً ایزوله داده (`postgres`، `redis`، `minio`، `backend`، `queue-worker`، `ai-service`). سرویس `frontend` هیچ دسترسی مستقیمی به `data_net` ندارد.
- **`mgmt_net` (`internal: true`)**: شبکه پایش (`prometheus`، `grafana`، `loki`، `promtail` و Exporterها).

## ۲. راه‌اندازی Staging / Production
1. کپی فایل تنظیمات و جایگزینی کلیدهای واقعی:
   ```bash
   cp infra/.env.example infra/.env
   ```
2. قرار دادن گواهی TLS در `infra/nginx/certs/fullchain.pem` و `infra/nginx/certs/privkey.pem` (دستور نمونه در `infra/nginx/certs/README.md`).
3. اجرای پشته:
   ```bash
   docker compose --env-file infra/.env -f infra/docker-compose.yml up -d --build
   ```
   *(برای محیط توسعه و دسترسی لوکال به پورت‌های داخلی، از `-f infra/docker-compose.dev.yml` روی `127.0.0.1` استفاده کنید.)*

## ۳. پشتیبان‌گیری و بازیابی رمزنگاری‌شده (AES-256-CBC + PBKDF2 + SHA-256)
- **پشتیبان‌گیری ویندوز/لوکال:**
  ```powershell
  $env:BACKUP_ENCRYPTION_KEY="your-strong-passphrase"
  .\infra\scripts\backup.ps1 -Mode sqlite
  ```
- **بازیابی ویندوز/لوکال:**
  ```powershell
  .\infra\scripts\restore.ps1 -BackupFile .\infra\backups\<archive>.tar.gz.enc -Mode sqlite -TargetDbPath .\backend\database\database.sqlite -TargetStoragePath .\backend\storage\app
  ```
- **آزمون خودکار چرخه کامل Backup/Restore و تطبیق SHA-256:**
  ```powershell
  .\infra\scripts\test-backup-restore.ps1
  ```
- **پشتیبان‌گیری لینوکس/Staging (PostgreSQL + MinIO):**
  ```bash
  export BACKUP_ENCRYPTION_KEY="your-strong-passphrase"
  ./infra/scripts/backup.sh --mode postgres
  ```
