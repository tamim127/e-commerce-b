# Backup and recovery

Scripts: `deploy/backup.sh`, `deploy/restore.sh`, `deploy/db-roles.sql`, and for the PC stack `deploy/local-tunnel/backup.ps1`. Status: scripts verified locally against
throwaway PostgreSQL databases (evidence below); no production schedule exists yet because there is no production
database (B6).

## Live PC stack (deploy/local-tunnel): encrypted backups and the restore drill (2026-12-24)

This section is the procedure for the stack that runs on the owner's PC. The generic host procedure below
(`deploy/backup.sh`) now also encrypts: it requires `BACKUP_PASSPHRASE` (or `BACKUP_ALLOW_PLAINTEXT=1` for a throwaway test), writes
`.dump.enc`, applies the same daily/weekly retention (`KEEP_DAILY`, `KEEP_WEEKLY`) and supports `OFFSITE_DIR`; `restore.sh` opens `.dump.enc` with `BACKUP_PASSPHRASE`.

| Item | Value |
|---|---|
| Tool | `deploy\local-tunnel\backup.ps1` (manual: `backup.ps1 before-update`; daily 02:30 by `register-tasks.ps1`) |
| Format | pg_dump custom format, compressed, then openssl aes-256-cbc (PBKDF2 600000, salt); file `kroybela-<UTC>[-label].dump.enc` + `.sha256` + `.manifest.tsv` |
| Key | `BACKUP_PASSPHRASE` in `deploy\local-tunnel\.env.live`. **Store a copy in a password manager, never in the same place as the backups.** Lost passphrase = unreadable backups. |
| Retention | newest backup of each of the last 7 days + each of the last 4 weeks; labelled backups 30 days. Same rule in `OFFSITE_DIR` |
| Offsite | `OFFSITE_DIR=<second drive or synced cloud folder>` in `.env.live` (files are encrypted, safe to sync) |
| Self-check | every run restores the new file into a throwaway database and compares all row counts; exit 0 only if it matches |
| RPO / RTO | up to 24 h of orders lost (daily dump; run `backup.ps1` before risky changes) / about 30 minutes |

### Monthly restore drill (live PC stack)

1. Pick the newest file in `deploy\local-tunnel\backups` **and** the newest copy in `OFFSITE_DIR` (the offsite copy is the one that matters when the PC is gone).
2. Run the drill. It verifies the checksum, decrypts, restores into a throwaway database inside the db container and compares row counts:
   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\backup.ps1 -DrillFile "E:\kroybela-backups\kroybela-20261224T023000Z.dump.enc"
   ```
   Expect `DRILL PASSED` (exit code 0). `DRILL FAILED` means: wrong `BACKUP_PASSPHRASE`, damaged file, or incompatible archive: take a new backup now and investigate.
3. Once a quarter, do the drill from the **offsite copy on a different PC** with only the passphrase from the password manager
   (Docker + Git for Windows' openssl): `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:KB_BACKUP_PASSPHRASE -in X.dump.enc | pg_restore --list`.
4. Write the date, file name and result in the operations log. Check `Get-ScheduledTask -TaskName 'KroyBela*' | Get-ScheduledTaskInfo` (`LastTaskResult` must be 0).

### Disaster recovery (live PC stack): database lost or damaged

1. Stop the app, keep the database running: `docker compose -p kroybela-live -f deploy\local-tunnel\compose.yml --env-file deploy\local-tunnel\.env.live stop web api`.
2. Take a backup of what is left (`backup.ps1 damaged`) unless the database cannot start.
3. Recreate the database and restore (PowerShell; the passphrase comes from `.env.live`, do not paste it into the command):
   ```powershell
   $db = (docker ps -q --filter "label=com.docker.compose.project=kroybela-live" --filter "label=com.docker.compose.service=db")
   docker exec $db psql -U kroybela -d postgres -c "DROP DATABASE IF EXISTS kroybela WITH (FORCE)" -c "CREATE DATABASE kroybela WITH TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'"
   $env:KB_BACKUP_PASSPHRASE = ((Get-Content deploy\local-tunnel\.env.live | Select-String '^BACKUP_PASSPHRASE=').Line -replace '^BACKUP_PASSPHRASE=','')
   cmd /c "openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -salt -pass env:KB_BACKUP_PASSPHRASE -in <backup>.dump.enc | docker exec -i $db pg_restore -U kroybela -d kroybela --no-owner --no-privileges --exit-on-error --single-transaction"
   Remove-Item Env:KB_BACKUP_PASSPHRASE
   powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\apply-db-roles.ps1 -Verify   # re-applies ownership and grants
   powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\start.ps1
   ```
   (`openssl` is the one from Git for Windows: `C:\Program Files\Git\usr\bin\openssl.exe` if it is not on the PATH. If the volume is gone
   completely, start the stack once so the database is created with its roles, then restore as above.)
4. Restore uploaded images from `uploads.tgz` (DEPLOY_LOCAL_TUNNEL.md, Backups) if the volume was lost.
5. Check the shop, place a test order, then reconcile orders placed after the backup time (SSLCommerz dashboard, COD records).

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
