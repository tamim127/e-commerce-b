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
#   RETENTION_DAYS      delete backups older than this many days (default 14)
#   MIN_KEEP            always keep at least this many newest backups, whatever their age (default 7)
#   BACKUP_UPLOAD_CMD   optional off-site copy hook, run as: $BACKUP_UPLOAD_CMD <dump> <sha256> <manifest>
#                       (e.g. a script wrapping `aws s3 cp` / `rclone copy`; encrypt before upload if the target is
#                       not encrypted at rest)
#   PG_BIN              optional directory with pg_dump/psql/pg_restore matching the server major version (17)
#
# Output: <BACKUP_DIR>/kroybela-<UTC timestamp>[-label].dump  +  .dump.sha256  +  .manifest.tsv
# Exit codes: 0 ok, 1 failure (partial files are removed).
set -eu
umask 077

: "${DATABASE_URL:?DATABASE_URL is required}"
LABEL="${1:-}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
MIN_KEEP="${MIN_KEEP:-7}"
BIN="${PG_BIN:+$PG_BIN/}"

case "$LABEL" in *[!A-Za-z0-9_-]*) echo "label may contain only A-Z a-z 0-9 _ -" >&2; exit 1 ;; esac
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BASE="$BACKUP_DIR/kroybela-$STAMP${LABEL:+-$LABEL}"
DUMP="$BASE.dump"
MANIFEST="$BASE.manifest.tsv"

cleanup_partial() { rm -f "$DUMP" "$DUMP.sha256" "$MANIFEST"; }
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

if command -v sha256sum > /dev/null 2>&1; then
  (cd "$BACKUP_DIR" && sha256sum "$(basename "$DUMP")") > "$DUMP.sha256"
else
  (cd "$BACKUP_DIR" && shasum -a 256 "$(basename "$DUMP")") > "$DUMP.sha256"
fi
trap - EXIT

SIZE="$(wc -c < "$DUMP" | tr -d ' ')"
TABLES="$(wc -l < "$MANIFEST" | tr -d ' ')"
echo "[backup] ok: $DUMP ($SIZE bytes, $TABLES tables)"

if [ -n "${BACKUP_UPLOAD_CMD:-}" ]; then
  echo "[backup] off-site copy"
  $BACKUP_UPLOAD_CMD "$DUMP" "$DUMP.sha256" "$MANIFEST"
fi

# Retention: newest MIN_KEEP always kept; older ones removed once past RETENTION_DAYS.
echo "[backup] retention: keep >= $MIN_KEEP newest, delete older than $RETENTION_DAYS days"
ls -1t "$BACKUP_DIR"/kroybela-*.dump 2>/dev/null | tail -n +"$((MIN_KEEP + 1))" | while IFS= read -r old; do
  if [ -n "$(find "$old" -mtime +"$RETENTION_DAYS" 2>/dev/null)" ]; then
    echo "[backup] delete $old"
    rm -f "$old" "$old.sha256" "${old%.dump}.manifest.tsv"
  fi
done
