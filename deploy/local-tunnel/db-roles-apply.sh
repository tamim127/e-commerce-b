#!/bin/sh
# Applies deploy/db-roles.sql (least-privilege roles) and sets the three role passwords from ENVIRONMENT variables.
# Runs INSIDE the db container as the Postgres superuser over the local socket (no password, nothing on the network).
# Safe to re-run: roles are created only if missing, grants are re-applied, passwords are re-set to the env values.
#
# Env (required): KB_MIGRATOR_PASSWORD KB_APP_PASSWORD KB_BACKUP_PASSWORD, POSTGRES_USER, POSTGRES_DB
# Env (optional): KB_ROLES_SQL (default /opt/kb/db-roles.sql), PGHOST (default /var/run/postgresql),
#                 KB_REVOKE_OTHER_DBS  space-separated databases whose PUBLIC connect right is revoked so the app roles
#                 cannot even connect to them (default: "postgres template1"; the superuser is unaffected).
# Passwords are read by psql with \getenv, so they never appear in a command line or in output.
set -eu
: "${POSTGRES_USER:?}" "${POSTGRES_DB:?}" "${KB_MIGRATOR_PASSWORD:?}" "${KB_APP_PASSWORD:?}" "${KB_BACKUP_PASSWORD:?}"
SQL="${KB_ROLES_SQL:-/opt/kb/db-roles.sql}"
export PGHOST="${PGHOST:-/var/run/postgresql}"
[ -f "$SQL" ] || { echo "db-roles: missing $SQL" >&2; exit 1; }
case "$POSTGRES_DB" in *[!A-Za-z0-9_]*) echo "db-roles: unsupported database name" >&2; exit 1 ;; esac

echo "[db-roles] applying $SQL to database $POSTGRES_DB"
psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v db="$POSTGRES_DB" -f "$SQL"

echo "[db-roles] setting role passwords (values not shown)"
psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
\set QUIET on
\getenv mpw KB_MIGRATOR_PASSWORD
\getenv apw KB_APP_PASSWORD
\getenv bpw KB_BACKUP_PASSWORD
SET password_encryption = 'scram-sha-256';
ALTER ROLE kb_migrator PASSWORD :'mpw';
ALTER ROLE kb_app PASSWORD :'apw';
ALTER ROLE kb_backup PASSWORD :'bpw';
SQL

# The app roles must not be able to open other databases (default: PUBLIC may CONNECT to every database).
for other in ${KB_REVOKE_OTHER_DBS-postgres template1}; do
  case "$other" in "$POSTGRES_DB" | *[!A-Za-z0-9_]*) continue ;; esac
  if [ "$(psql -X -At -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "select 1 from pg_database where datname='$other'")" = "1" ]; then
    psql -X -q -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "REVOKE CONNECT ON DATABASE \"$other\" FROM PUBLIC"
    echo "[db-roles] PUBLIC can no longer connect to database $other"
  fi
done
echo "[db-roles] done: kb_migrator (owner, migrations), kb_app (API, DML only), kb_backup (read-only)"
