#!/bin/sh
# Restores a deploy/backup.sh archive into a TARGET database and verifies it.
#
#   TARGET_DATABASE_URL=postgresql://postgres:***@host:5432/kroybela_restore_check deploy/restore.sh <file.dump>
#
# Default use is a restore DRILL into a new, empty database (the monthly verification in BACKUP_AND_RECOVERY.md).
# Restoring over a live database is a disaster-recovery action and requires ALLOW_NON_EMPTY_TARGET=yes
# (stop the API first; take a fresh backup of the damaged database first).
#
# Env:
#   TARGET_DATABASE_URL     database to restore into (required). Created by you beforehand (CREATE DATABASE ...).
#   ALLOW_NON_EMPTY_TARGET  "yes" to restore into a database that already has tables (objects are dropped first)
#   BACKUP_PASSPHRASE       required for an encrypted <name>.dump.enc (same value the backup used); read from the environment only
#   APP_ROLE                optional role to GRANT app privileges to after restore (e.g. kb_app); see db-roles.sql
#   PG_BIN                  optional directory with pg_restore/psql (major version 17)
#
# Verification: checksum, archive listing, single-transaction restore (all or nothing), then the row count of every
# table is compared with the manifest written at backup time. Exit 0 only if everything matches.
set -eu

DUMP="${1:?usage: restore.sh <file.dump>}"
: "${TARGET_DATABASE_URL:?TARGET_DATABASE_URL is required}"
BIN="${PG_BIN:+$PG_BIN/}"
case "$DUMP" in *.dump.enc) MANIFEST="${DUMP%.dump.enc}.manifest.tsv" ;; *) MANIFEST="${DUMP%.dump}.manifest.tsv" ;; esac
DIR="$(dirname "$DUMP")"
umask 077
TMP="$(mktemp)"
PLAIN=""
trap 'rm -f "$TMP" "$PLAIN"' EXIT

[ -f "$DUMP" ] || { echo "no such file: $DUMP" >&2; exit 1; }

echo "[restore] 1/5 checksum"
if [ -f "$DUMP.sha256" ]; then
  if command -v sha256sum > /dev/null 2>&1; then (cd "$DIR" && sha256sum -c "$(basename "$DUMP").sha256")
  else (cd "$DIR" && shasum -a 256 -c "$(basename "$DUMP").sha256"); fi
else
  echo "[restore] WARNING: no .sha256 next to the dump; integrity not verified" >&2
fi

ENCRYPTED_DUMP="$DUMP"
case "$DUMP" in
  *.dump.enc)
    : "${BACKUP_PASSPHRASE:?BACKUP_PASSPHRASE is required to open an encrypted backup}"
    PLAIN="$(mktemp)"
    echo "[restore] decrypting to a private temporary file (deleted on exit)"
    KB_BACKUP_PASSPHRASE="$BACKUP_PASSPHRASE" openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:KB_BACKUP_PASSPHRASE -in "$ENCRYPTED_DUMP" -out "$PLAIN" \
      || { echo "[restore] decryption failed: wrong BACKUP_PASSPHRASE or damaged file" >&2; exit 1; }
    DUMP="$PLAIN"
    ;;
esac

echo "[restore] 2/5 archive listing"
"${BIN}pg_restore" --list "$DUMP" > /dev/null

echo "[restore] 3/5 target check"
existing="$("${BIN}psql" --dbname="$TARGET_DATABASE_URL" -X -A -t -v ON_ERROR_STOP=1 -c \
  "SELECT count(*) FROM information_schema.tables WHERE table_schema NOT IN ('pg_catalog','information_schema')" | tr -d '\r')"
CLEAN=""
if [ "$existing" != "0" ]; then
  if [ "${ALLOW_NON_EMPTY_TARGET:-}" != "yes" ]; then
    echo "[restore] target has $existing tables. Refusing. Use an empty database, or set ALLOW_NON_EMPTY_TARGET=yes for disaster recovery." >&2
    exit 1
  fi
  CLEAN="--clean --if-exists"
  echo "[restore] target not empty: existing objects will be dropped and replaced"
fi

echo "[restore] 4/5 restore (single transaction)"
# shellcheck disable=SC2086
"${BIN}pg_restore" --dbname="$TARGET_DATABASE_URL" --no-owner --no-privileges --exit-on-error --single-transaction $CLEAN "$DUMP"

if [ -n "${APP_ROLE:-}" ]; then
  case "$APP_ROLE" in *[!a-z0-9_]*) echo "invalid APP_ROLE" >&2; exit 1 ;; esac
  "${BIN}psql" --dbname="$TARGET_DATABASE_URL" -X -v ON_ERROR_STOP=1 -c "
    GRANT USAGE ON SCHEMA public TO $APP_ROLE;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO $APP_ROLE;
    GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO $APP_ROLE;"
fi

echo "[restore] 5/5 verify row counts against the backup manifest"
if [ ! -f "$MANIFEST" ]; then
  echo "[restore] WARNING: no manifest ($MANIFEST); only checking the migrations table" >&2
  "${BIN}psql" --dbname="$TARGET_DATABASE_URL" -X -A -t -v ON_ERROR_STOP=1 -c 'SELECT count(*) FROM "_prisma_migrations"'
  exit 0
fi
mismatch=0
while IFS="$(printf '\t')" read -r table expected; do
  expected="$(printf '%s' "$expected" | tr -d '\r')"
  [ -n "$table" ] || continue
  schema="${table%%.*}"; name="${table#*.}"
  actual="$("${BIN}psql" --dbname="$TARGET_DATABASE_URL" -X -A -t -v ON_ERROR_STOP=1 \
    -c "SELECT count(*) FROM \"$schema\".\"$name\"" 2>/dev/null | tr -d '\r' || echo missing)"
  if [ "$actual" != "$expected" ]; then
    echo "MISMATCH $table expected=$expected actual=$actual" | tee -a "$TMP"
    mismatch=1
  fi
done < "$MANIFEST"
if [ "$mismatch" -ne 0 ]; then echo "[restore] VERIFICATION FAILED ($(wc -l < "$TMP" | tr -d ' ') tables differ)"; exit 1; fi
echo "[restore] VERIFIED: $(wc -l < "$MANIFEST" | tr -d ' ') tables match the backup manifest"
