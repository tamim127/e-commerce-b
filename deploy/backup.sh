#!/bin/sh
# PostgreSQL logical backup (pg_dump custom format) with checksum, row-count manifest, verification and retention.
#
#   DATABASE_URL=postgresql://backup_user:***@host:5432/kroybela deploy/backup.sh [label]
#
# Env:
#   DATABASE_URL        source database (required). Prefer a read-only role (kb_backup in deploy/db-roles.sql).
#                       Tip: keep the password in ~/.pgpass (chmod 600) and leave it out of the URL so it never
#                       appears in the process list.
#   BACKUP_DIR          output directory (default ./backups)
#   KEEP_DAILY / KEEP_WEEKLY  keep the newest backup of each of the last N days (default 7) and of each of the last M
#                       ISO weeks (default 4); everything else is deleted. Labelled backups (pre-<sha>) are kept 30 days.
#   RETENTION_DAYS / MIN_KEEP  legacy names, ignored when KEEP_DAILY or KEEP_WEEKLY is set (see below)
#   BACKUP_PASSPHRASE   REQUIRED: the dump is encrypted with openssl aes-256-cbc (PBKDF2, 600000 iterations, salt) into
#                       <name>.dump.enc and the plaintext is deleted. Read from the environment only, never printed.
#                       BACKUP_ALLOW_PLAINTEXT=1 is the explicit opt-out (not for production).
#   OFFSITE_DIR         optional second location (second drive, mounted share, synced folder): the encrypted files are
#                       copied there, re-checked by checksum, and the same retention is applied. A failed copy exits 3.
#   BACKUP_UPLOAD_CMD   optional off-site copy hook, run as: $BACKUP_UPLOAD_CMD <dump> <sha256> <manifest>
#                       (e.g. a script wrapping `aws s3 cp` / `rclone copy`)
#   PG_BIN              optional directory with pg_dump/psql/pg_restore matching the server major version (17)
#
# Output: <BACKUP_DIR>/kroybela-<UTC timestamp>[-label].dump.enc  +  .dump.enc.sha256  +  .manifest.tsv
# Exit codes: 0 ok, 1 failure (partial files are removed), 3 backup ok but the OFFSITE_DIR copy failed.
set -eu
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
LABEL="${1:-}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
KEEP_DAILY="${KEEP_DAILY:-${MIN_KEEP:-7}}"
KEEP_WEEKLY="${KEEP_WEEKLY:-4}"
KEEP_LABEL_DAYS=30
OFFSITE_DIR="${OFFSITE_DIR:-}"
if [ -z "${BACKUP_PASSPHRASE:-}" ] && [ "${BACKUP_ALLOW_PLAINTEXT:-}" != "1" ]; then
  echo "BACKUP_PASSPHRASE is required (backups are encrypted). Set BACKUP_ALLOW_PLAINTEXT=1 only for a throwaway test." >&2
  exit 1
fi
if [ -n "${BACKUP_PASSPHRASE:-}" ] && ! command -v openssl > /dev/null 2>&1; then echo "openssl is required to encrypt the backup" >&2; exit 1; fi
BIN="${PG_BIN:+$PG_BIN/}"

case "$LABEL" in *[!A-Za-z0-9_-]*) echo "label may contain only A-Z a-z 0-9 _ -" >&2; exit 1 ;; esac
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE="$BACKUP_DIR/kroybela-$STAMP${LABEL:+-$LABEL}"
DUMP="$BASE.dump"
MANIFEST="$BASE.manifest.tsv"

cleanup_partial() { rm -f "$DUMP" "$DUMP.enc" "$DUMP.enc.part" "$DUMP.sha256" "$DUMP.enc.sha256" "$MANIFEST"; }
trap 'cleanup_partial; echo "backup FAILED" >&2' EXIT

echo "[backup] dumping to $DUMP"
"${BIN}pg_dump" --dbname="$DATABASE_URL" --format=custom --compress=6 --no-owner --no-privileges \
  --quote-all-identifiers --file="$DUMP"

# Row counts at backup time (exact counts; the restore check compares against them).
"${BIN}psql" --dbname="$DATABASE_URL" -X -A -t -F "$(printf '\t')" -v ON_ERROR_STOP=1 -c "
  SELECT format('%s.%s', table_schema, table_name),
         (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', table_schema, table_name), false, true, '')))[1]::text
  FROM information_schema.tables
  WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema')
  ORDER BY 1;" | tr -d '\r' > "$MANIFEST"

# Verify: the archive must be readable and contain the migrations table.
"${BIN}pg_restore" --list "$DUMP" > /dev/null
if ! "${BIN}pg_restore" --list "$DUMP" | grep -q '_prisma_migrations'; then
  echo "[backup] WARNING: _prisma_migrations not found in archive (empty or non-Prisma database?)" >&2
fi

if [ -n "${BACKUP_PASSPHRASE:-}" ]; then
  echo "[backup] encrypting (aes-256-cbc, pbkdf2)"
  KB_BACKUP_PASSPHRASE="$BACKUP_PASSPHRASE" openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:KB_BACKUP_PASSPHRASE \
    -in "$DUMP" -out "$DUMP.enc.part"
  mv "$DUMP.enc.part" "$DUMP.enc"
  rm -f "$DUMP"
  OUT="$DUMP.enc"
else
  echo "[backup] WARNING: plaintext backup (BACKUP_ALLOW_PLAINTEXT=1)" >&2
  OUT="$DUMP"
fi

if command -v sha256sum > /dev/null 2>&1; then
  (cd "$BACKUP_DIR" && sha256sum "$(basename "$OUT")") > "$OUT.sha256"
else
  (cd "$BACKUP_DIR" && shasum -a 256 "$(basename "$OUT")") > "$OUT.sha256"
fi
trap - EXIT

SIZE="$(wc -c < "$OUT" | tr -d ' ')"
TABLES="$(wc -l < "$MANIFEST" | tr -d ' ')"
echo "[backup] ok: $OUT ($SIZE bytes, $TABLES tables)"

if [ -n "${BACKUP_UPLOAD_CMD:-}" ]; then
  echo "[backup] off-site copy hook"
  $BACKUP_UPLOAD_CMD "$OUT" "$OUT.sha256" "$MANIFEST"
fi

# Retention (GFS): keep the newest backup of each of the last KEEP_DAILY days and of each of the last KEEP_WEEKLY ISO
# weeks, plus labelled backups younger than KEEP_LABEL_DAYS. Works on <dir>; also applied to OFFSITE_DIR.
retention() {
  dir="$1"
  ls -1 "$dir"/kroybela-*.dump.enc "$dir"/kroybela-*.dump 2>/dev/null | sort -r > "$TMP_LIST" || true
  : > "$TMP_KEEP"
  cutoff="$(date -u -d "-$KEEP_LABEL_DAYS days" +%Y%m%d 2>/dev/null || date -u -v-"$KEEP_LABEL_DAYS"d +%Y%m%d)"
  days=0; weeks=0; lastday=""; lastweek=""
  while IFS= read -r f; do
    name="$(basename "$f")"; stampd="$(printf '%s' "$name" | sed -n 's/^kroybela-\([0-9]\{8\}\)T.*/\1/p')"
    [ -n "$stampd" ] || { echo "$f" >> "$TMP_KEEP"; continue; }
    label="$(printf '%s' "$name" | sed -n 's/^kroybela-[0-9]\{8\}T[0-9]\{6\}Z-\(.*\)\.dump\(\.enc\)\{0,1\}$/\1/p')"
    week="$(date -u -d "$(printf '%s' "$stampd" | sed 's/\(....\)\(..\)\(..\)/\1-\2-\3/')" +%G-%V 2>/dev/null || echo "$stampd")"
    if [ "$stampd" != "$lastday" ]; then lastday="$stampd"; days=$((days + 1)); [ "$days" -le "$KEEP_DAILY" ] && echo "$f" >> "$TMP_KEEP"; fi
    if [ "$week" != "$lastweek" ]; then lastweek="$week"; weeks=$((weeks + 1)); [ "$weeks" -le "$KEEP_WEEKLY" ] && echo "$f" >> "$TMP_KEEP"; fi
    if [ -n "$label" ] && [ "$stampd" -ge "$cutoff" ]; then echo "$f" >> "$TMP_KEEP"; fi
  done < "$TMP_LIST"
  while IFS= read -r f; do
    grep -qxF "$f" "$TMP_KEEP" && continue
    echo "[backup] retention: delete $f"
    rm -f "$f" "$f.sha256" "${f%.enc}" "${f%.dump.enc}.manifest.tsv" "${f%.dump}.manifest.tsv"
  done < "$TMP_LIST"
}
TMP_LIST="$(mktemp)"; TMP_KEEP="$(mktemp)"
trap 'rm -f "$TMP_LIST" "$TMP_KEEP"' EXIT
retention "$BACKUP_DIR"

if [ -n "$OFFSITE_DIR" ]; then
  echo "[backup] offsite copy -> $OFFSITE_DIR"
  if mkdir -p "$OFFSITE_DIR" \
     && cp "$OUT" "$OFFSITE_DIR/$(basename "$OUT").part" && mv "$OFFSITE_DIR/$(basename "$OUT").part" "$OFFSITE_DIR/$(basename "$OUT")" \
     && cp "$OUT.sha256" "$MANIFEST" "$OFFSITE_DIR/" \
     && (cd "$OFFSITE_DIR" && { sha256sum -c "$(basename "$OUT").sha256" > /dev/null 2>&1 || shasum -a 256 -c "$(basename "$OUT").sha256" > /dev/null 2>&1; }); then
    retention "$OFFSITE_DIR"
    echo "[backup] offsite copy ok"
  else
    echo "[backup] OFFSITE COPY FAILED ($OFFSITE_DIR). The local backup is kept." >&2
    exit 3
  fi
else
  echo "[backup] WARNING: no OFFSITE_DIR: the only copy is on this machine" >&2
fi
