#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Hezar Roosta Encrypted Restore Script (Linux / Staging / Production)
# Verifies outer .sha256 -> decrypts AES-256-CBC -> verifies inner checksums -> restores
# ==============================================================================

BACKUP_FILE=""
MODE="postgres"
TARGET_SQLITE=""
TARGET_STORAGE=""
PG_CONTAINER="${PG_CONTAINER:-hr-postgres}"
DB_NAME="${DB_DATABASE:-hezar_roosta}"
DB_USER="${DB_USERNAME:-hezar_app}"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --file) BACKUP_FILE="$2"; shift 2 ;;
    --mode) MODE="$2"; shift 2 ;;
    --target-sqlite) TARGET_SQLITE="$2"; shift 2 ;;
    --target-storage) TARGET_STORAGE="$2"; shift 2 ;;
    *) echo "Unknown argument: $1" >&2; exit 2 ;;
  esac
done

if [[ -z "$BACKUP_FILE" || ! -f "$BACKUP_FILE" ]]; then
  echo "ERROR: --file <backup.tar.gz.enc> is required and must exist." >&2
  exit 1
fi

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERROR: BACKUP_ENCRYPTION_KEY environment variable must be set." >&2
  exit 1
fi

SHA_FILE="${BACKUP_FILE}.sha256"
if [[ ! -f "$SHA_FILE" ]]; then
  echo "ERROR: Integrity sidecar missing: ${SHA_FILE}" >&2
  exit 1
fi

echo "[restore] Verifying encrypted archive SHA-256 checksum..."
(
  cd "$(dirname "$BACKUP_FILE")"
  sha256sum -c "$(basename "$SHA_FILE")"
)

STAGING_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGING_DIR"' EXIT

echo "[restore] Decrypting archive..."
openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 \
  -pass env:BACKUP_ENCRYPTION_KEY \
  -in "$BACKUP_FILE" \
  -out "${STAGING_DIR}/payload.tar.gz"

tar -xzf "${STAGING_DIR}/payload.tar.gz" -C "$STAGING_DIR"

echo "[restore] Verifying inner file SHA-256 checksums..."
(
  cd "$STAGING_DIR"
  sha256sum -c checksums.sha256
)

if [[ "$MODE" == "postgres" ]]; then
  echo "[restore] Restoring PostgreSQL database '${DB_NAME}'..."
  docker exec -i "$PG_CONTAINER" pg_restore --clean --if-exists --no-owner -U "$DB_USER" -d "$DB_NAME" < "${STAGING_DIR}/db/postgres.dump"
  if [[ -n "$TARGET_STORAGE" && -d "${STAGING_DIR}/storage" ]]; then
    mkdir -p "$TARGET_STORAGE"
    cp -a "${STAGING_DIR}/storage/." "$TARGET_STORAGE/"
  fi
elif [[ "$MODE" == "sqlite" ]]; then
  if [[ -z "$TARGET_SQLITE" ]]; then
    echo "ERROR: --target-sqlite is required in sqlite mode." >&2
    exit 1
  fi
  mkdir -p "$(dirname "$TARGET_SQLITE")"
  if [[ -f "$TARGET_SQLITE" ]]; then
    cp -a "$TARGET_SQLITE" "${TARGET_SQLITE}.pre-restore.bak"
  fi
  cp -a "${STAGING_DIR}/db/database.sqlite" "$TARGET_SQLITE"
  if [[ -n "$TARGET_STORAGE" && -d "${STAGING_DIR}/storage" ]]; then
    mkdir -p "$TARGET_STORAGE"
    cp -a "${STAGING_DIR}/storage/." "$TARGET_STORAGE/"
  fi
else
  echo "ERROR: Invalid mode '${MODE}'." >&2
  exit 1
fi

echo "[restore] SUCCESS: Backup restored and verified."
