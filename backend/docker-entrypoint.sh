#!/usr/bin/env bash
set -e

cd /var/www/html

if [ ! -f .env ] && [ -f .env.example ]; then
  cp .env.example .env
fi

if [ -z "${APP_KEY:-}" ]; then
  export APP_KEY="base64:$(php -r 'echo base64_encode(random_bytes(32));')"
fi

if [ "${DB_CONNECTION:-sqlite}" = "sqlite" ]; then
  DB_FILE="${DB_DATABASE:-/var/www/html/database/database.sqlite}"
  mkdir -p "$(dirname "$DB_FILE")"
  if [ ! -f "$DB_FILE" ]; then
    touch "$DB_FILE"
  fi
fi

php artisan config:clear || true
php artisan route:clear || true
php artisan migrate --force --no-interaction

# Seed Demo data once if database is empty
USER_COUNT=$(php -r "
require 'vendor/autoload.php';
\$app = require 'bootstrap/app.php';
\$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
try { echo App\Models\User::count(); } catch (Throwable \$e) { echo '0'; }
" 2>/dev/null || echo "0")

if [ "$USER_COUNT" = "0" ]; then
  echo "[hezar-roosta] Empty DB detected — running Demo seeders..."
  php artisan db:seed --class=DatabaseSeeder --force --no-interaction
  php artisan db:seed --class=RoleTemplatesSeeder --force --no-interaction || true
  php artisan db:seed --class=VillageWorkflowSeeder --force --no-interaction || true
  php artisan db:seed --class=KamarbastehSeeder --force --no-interaction || true
  php artisan db:seed --class=InvestmentOpportunitiesSeeder --force --no-interaction || true
fi

PORT="${PORT:-10000}"
echo "[hezar-roosta] Starting Laravel API on 0.0.0.0:${PORT}"
exec php -S "0.0.0.0:${PORT}" -t public
