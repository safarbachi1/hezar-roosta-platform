#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Hezar Roosta Encrypted Backup Script (Linux / Staging / Production)
# Supports:
#   --mode postgres : pg_dump (custom format) + MinIO/S3 or local storage sync
#   --mode sqlite   : safe SQLite online snapshot + local storage archive
# Encryption: OpenSSL AES-256-CBC with PBKDF2 (100,000 iterations) + SHA-256
# ==============================================================================

MODE="postgres"
OUTPUT_DIR="${BACKUP_DIR:-/var/backups/hezar-roosta}"
SQLITE_PATH="${SQLITE_PATH:-../backend/database/database.sqlite}"
STORAGE_PATH="${STORAGE_PATH:-../backend/storage/app}"
PG_CONTAINER="${PG_CONTAINER:-hr-postgres}"
DB_NAME="${DB_DATABASE:-hezar_roosta}"
DB_USER="${DB_USERNAME:-hezar_app}"
MINIO_ALIAS="${MINIO_ALIAS:-local}"
AWS_BUCKET="${AWS_BUCKET:-hezar-roosta-private}"
AWS_BACKUP_BUCKET="${AWS_BACKUP_BUCKET:-hezar-roosta-backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"
PROM_TEXTFILE="${PROM_TEXTFILE:-}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --mode) MODE="$2"; shift 2 ;;
    --output-dir) OUTPUT_DIR="$2"; shift 2 ;;
    --sqlite-path) SQLITE_PATH="$2"; shift 2 ;;
    --storage-path) STORAGE_PATH="$2"; shift 2 ;;
    --prom-textfile) PROM_TEXTFILE="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" || ${#BACKUP_ENCRYPTION_KEY} -lt 12 ]]; then
  echo "ERROR: BACKUP_ENCRYPTION_KEY must be set (>= 12 chars)." >&2
  exit 1
fi

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
STAGING_DIR="$(mktemp -d)"
ARCHIVE_NAME="hezar-roosta-${MODE}-${TIMESTAMP}.tar.gz.enc"
FINAL_ENC="${OUTPUT_DIR}/${ARCHIVE_NAME}"

write_metric() {
  local status="$1"
  if [[ -n "$PROM_TEXTFILE" ]]; then
    mkdir -p "$(dirname "$PROM_TEXTFILE")"
    cat > "${PROM_TEXTFILE}.tmp" <<EOF
# HELP hezar_backup_status Status of last backup job (1=success, 0=failed)
# TYPE hezar_backup_status gauge
hezar_backup_status ${status}
# HELP hezar_backup_last_success_timestamp_seconds Unix timestamp of last successful backup
# TYPE hezar_backup_last_success_timestamp_seconds gauge
hezar_backup_last_success_timestamp_seconds $(date +%s)
EOF
    mv "${PROM_TEXTFILE}.tmp" "$PROM_TEXTFILE"
  fi
}

cleanup() {
  rm -rf "$STAGING_DIR"
}
trap cleanup EXIT
trap 'write_metric 0' ERR

mkdir -p "$OUTPUT_DIR" "${STAGING_DIR}/db" "${STAGING_DIR}/storage"

if [[ "$MODE" == "postgres" ]]; then
  echo "[backup] Dumping PostgreSQL database '${DB_NAME}' from container '${PG_CONTAINER}'..."
  docker exec -i "$PG_CONTAINER" pg_dump -Fc -U "$DB_USER" "$DB_NAME" > "${STAGING_DIR}/db/postgres.dump"

  if command -v mc >/dev/null 2>&1 && mc ls "${MINIO_ALIAS}/${AWS_BUCKET}" >/dev/null 2>&1; then
    echo "[backup] Mirroring MinIO bucket '${AWS_BUCKET}'..."
    mc mirror --quiet "${MINIO_ALIAS}/${AWS_BUCKET}" "${STAGING_DIR}/storage/s3"
  elif [[ -d "$STORAGE_PATH" ]]; then
    echo "[backup] Copying local storage '${STORAGE_PATH}'..."
    cp -a "${STORAGE_PATH}/." "${STAGING_DIR}/storage/"
  fi
elif [[ "$MODE" == "sqlite" ]]; then
  if [[ ! -f "$SQLITE_PATH" ]]; then
    echo "ERROR: SQLite file not found: $SQLITE_PATH" >&2
    exit 1
  fi
  echo "[backup] Snapshotting SQLite database '${SQLITE_PATH}'..."
  if [[ -f "${SQLITE_PATH}-wal" || -f "${SQLITE_PATH}-shm" ]] && command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 "$SQLITE_PATH" ".backup '${STAGING_DIR}/db/database.sqlite'"
  else
    cp -a "$SQLITE_PATH" "${STAGING_DIR}/db/database.sqlite"
  fi
  if [[ -d "$STORAGE_PATH" ]]; then
    cp -a "${STORAGE_PATH}/." "${STAGING_DIR}/storage/"
  fi
else
  echo "ERROR: Invalid mode '${MODE}'. Expected 'postgres' or 'sqlite'." >&2
  exit 1
fi

echo "[backup] Generating manifest & SHA-256 checksums..."
(
  cd "$STAGING_DIR"
  find db storage -type f | sort | xargs -r sha256sum > checksums.sha256
  cat > manifest.json <<EOF
{
  "platform": "hezar-roosta",
  "mode": "${MODE}",
  "timestamp_utc": "${TIMESTAMP}",
  "cipher": "aes-256-cbc-pbkdf2-sha256"
}
EOF
)

echo "[backup] Compressing and encrypting with OpenSSL AES-256-CBC (PBKDF2)..."
tar -czf "${STAGING_DIR}/payload.tar.gz" -C "$STAGING_DIR" db storage checksums.sha256 manifest.json
openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt \
  -pass env:BACKUP_ENCRYPTION_KEY \
  -in "${STAGING_DIR}/payload.tar.gz" \
  -out "$FINAL_ENC"

(
  cd "$OUTPUT_DIR"
  sha256sum "$ARCHIVE_NAME" > "${ARCHIVE_NAME}.sha256"
)

# Optional upload to MinIO backup bucket
if [[ "$MODE" == "postgres" ]] && command -v mc >/dev/null 2>&1 && mc ls "${MINIO_ALIAS}/${AWS_BACKUP_BUCKET}" >/dev/null 2>&1; then
  mc cp --quiet "$FINAL_ENC" "${FINAL_ENC}.sha256" "${MINIO_ALIAS}/${AWS_BACKUP_BUCKET}/"
fi

# Enforce local retention policy
find "$OUTPUT_DIR" -maxdepth 1 -type f \( -name "*.tar.gz.enc" -o -name "*.tar.gz.enc.sha256" \) -mtime "+${RETENTION_DAYS}" -delete

write_metric 1
echo "[backup] SUCCESS: ${FINAL_ENC}"
