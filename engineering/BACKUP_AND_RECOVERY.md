# Backup and recovery

Scripts: `deploy/backup.sh`, `deploy/restore.sh`, `deploy/db-roles.sql`. Status: scripts verified locally against
throwaway PostgreSQL databases (evidence below); no production schedule exists yet because there is no production
database (B6).

## What must be protected

| Data | Where | Loss impact | Method |
|---|---|---|---|
| PostgreSQL (orders, customers, catalogue, settings, audit log, sessions, outbox) | managed Postgres or `db` service | critical | provider PITR + daily `backup.sh` logical dump |
| Uploaded media (product images) | `uploads` volume (`MEDIA_ROOT`) | high (catalogue images) | daily file sync (`rsync`/`restic`) of the volume, same retention |
| Configuration and secrets | `api.env`, `migrate.env`, `backup.env`, `web.env` on the host / secret manager | high | stored in the organisation's password manager/secret store, not in backups of the host |
| Code and images | Git + registry | low | immutable tags by commit SHA |

## Objectives (proposal; business to confirm)

- **RPO** (max data loss): 5 minutes with managed PITR; 24 hours if only the nightly logical dump exists.
- **RTO** (time to restore service): 2 hours for a full database restore.
- These numbers drive the provider choice: PITR is required to reach the 5-minute RPO.

## Schedule and retention

| Backup | When | Retention | Where |
|---|---|---|---|
| Provider automated backup + WAL (PITR) | continuous | 7-14 days (provider setting) | provider |
| `backup.sh` logical dump (custom format, compressed) | daily 02:30 Asia/Dhaka | `RETENTION_DAYS=14`, always keep newest `MIN_KEEP=7` | host `BACKUP_DIR` + off-site via `BACKUP_UPLOAD_CMD` (encrypted bucket in another region/account) |
| Pre-migration dump (`pre-<sha>` label) | every deploy with migrations (`deploy-host.sh`) | same rotation | same |
| Monthly archive | first dump of each month copied to a separate prefix | 12 months | off-site (legal/accounting retention: business to confirm) |
| Media volume | daily | 14 days + monthly | off-site |

Cron example (host, deploy user):

```cron
30 20 * * * cd /srv/kroybela && set -a && . ./backup.env && set +a && sh ./backup.sh nightly >> backup.log 2>&1
```
(20:30 UTC = 02:30 Asia/Dhaka.) Alert if no new dump in 26 hours (DEPLOYMENT_GUIDE "Monitoring").

## How backup.sh works

1. `pg_dump --format=custom --compress=6 --no-owner --no-privileges` with the read-only `kb_backup` role (`deploy/db-roles.sql`).
2. Writes a manifest (`.manifest.tsv`) with the exact row count of every table at backup time.
3. Verifies the archive is readable (`pg_restore --list`) and contains `_prisma_migrations`.
4. Writes a SHA-256 checksum (`.dump.sha256`). Files are created with `umask 077`.
5. Optional off-site hook `BACKUP_UPLOAD_CMD <dump> <sha256> <manifest>`.
6. Retention: deletes dumps older than `RETENTION_DAYS`, but never the newest `MIN_KEEP`.
Partial files are deleted on any failure; exit code is non-zero.

Note: the logical dump is consistent (single snapshot) but not continuous. Use client tools of the server's major
version or newer (PostgreSQL 17+ `pg_dump`); `PG_BIN` selects a specific installation.

## Restore procedures

### A. Monthly restore drill (verification; required)

```bash
createdb -h <host> -U <admin> --encoding=UTF8 --template=template0 kroybela_restore_check
TARGET_DATABASE_URL=postgresql://<admin>@<host>/kroybela_restore_check sh deploy/restore.sh backups/kroybela-<stamp>.dump
# expect: "[restore] VERIFIED: N tables match the backup manifest"
dropdb -h <host> -U <admin> kroybela_restore_check
```
`restore.sh` checks the checksum, lists the archive, refuses a non-empty target, restores in a single transaction
(all or nothing, `--exit-on-error`), optionally grants `APP_ROLE` privileges, and compares every table's row count with
the manifest. Record the date, dump name, duration and result in the operations log.

### B. Disaster recovery (database lost or corrupted)

1. Declare an incident (DEPLOYMENT_GUIDE runbook). Stop writes: `docker compose -f docker-compose.prod.yml stop web api`, maintenance page at the proxy.
2. If the database still exists, take a dump of its current state first (`backup.sh damaged`), for forensics.
3. Preferred: provider point-in-time restore to just before the incident, into a NEW instance.
   Otherwise: create a new UTF8 database, run `deploy/db-roles.sql`, then
   `TARGET_DATABASE_URL=<new db, admin role> APP_ROLE=kb_app sh deploy/restore.sh <latest good dump>`.
   (In-place restore over the old database: `ALLOW_NON_EMPTY_TARGET=yes`, drops and recreates the objects.)
4. Ensure the schema matches the image to run: `docker compose ... --profile migrate run --rm migrate` (applies any newer migrations; no-op otherwise).
5. Point `api.env` / `migrate.env` / `backup.env` to the new database, start `api` and `web`, run `healthcheck.sh`.
6. Restore media from the same point in time.
7. Reconcile: orders/payments between the backup time and the incident (payment provider dashboard, COD courier
   records, API logs by `requestId`). Invalidate sessions if the incident involved credential exposure.
8. Postmortem.

### C. Single table / accidental delete

Restore the latest dump into a scratch database (procedure A without dropping it), then copy the needed rows with
`psql`/`\copy` into production inside a transaction, reviewed by a second person. Never restore a full dump over
production to recover a few rows.

## Local development

- Embedded Postgres data: `backend/.pgdata` (git-ignored). Disposable; recreate with `db-create.mjs` + migrations + seeds.
- Compose: data in the `kroybela_pgdata` volume; `docker compose down -v` deletes it. Ad-hoc backup:
  `DATABASE_URL=postgresql://kroybela:kroybela_dev_only@localhost:5432/kroybela BACKUP_DIR=deploy/backups sh deploy/backup.sh`
  (`deploy/backups` is also mounted at `/backups` in the `db` container).

## Verification evidence (2026-12-23, Agent 10)

Run on the embedded PostgreSQL 17 server (port 54329) with PostgreSQL 18 client tools, using throwaway databases
`kb_a10_roles` / `kb_a10_restore` and temporary roles, all dropped afterwards:

| Check | Result |
|---|---|
| `db-roles.sql` applied; `prisma migrate deploy` as `kb_migrator` | OK (45 tables) |
| `kb_app`: `CREATE TABLE` | denied (`permission denied for schema public`) |
| `kb_app`: INSERT into a table | allowed (reached constraint checks) |
| `kb_backup`: DELETE | denied (`read-only transaction`) |
| `backup.sh` as `kb_backup` (Bengali data present) | OK, 45-table manifest, checksum written |
| `restore.sh` into empty DB | `VERIFIED: 45 tables match` |
| `restore.sh` into non-empty DB without override | refused, exit 1 |
| DR restore with `ALLOW_NON_EMPTY_TARGET=yes` after deleting a row | row restored |
| Manifest tampered | `VERIFICATION FAILED`, exit 1 |
| Dump tampered | checksum FAILED, exit 1 |
| Retention (`MIN_KEEP=2`, 4 old fake dumps) | 3 oldest deleted, newest kept |

Not verified: off-site upload hook (no target), cron scheduling, provider PITR, media backup.
