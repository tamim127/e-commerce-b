# Agent 10 status (DevOps, CI/CD, security)

Resources: DB `kb_a10` (UTF8, migrated), API 4110, Next 3210, `NEXT_DIST_DIR=.next-a10`. No servers running.

## Done (with evidence)
- `Dockerfile` (web, multi-stage, non-root, works with/without `output: "standalone"`), `backend/Dockerfile` (deps / prod-deps / build / `migrate` target / `runtime` default target, non-root, healthcheck on /health), `.dockerignore`, `backend/.dockerignore`.
- `docker-compose.yml` (db pg17 + named volume + healthcheck, `db-test` tmpfs profile, one-off `migrate`, `seed` profile, api, web), `docker-compose.test.yml` (containerised backend unit+e2e). Evidence: `docker compose -f docker-compose.yml --profile test --profile seed config -q` OK; `docker compose -f docker-compose.test.yml config -q` OK. NOT built/run (B1: no Docker daemon).
- `.github/workflows/ci.yml` (frontend, backend, backend-e2e with pg17 service + migrate deploy + drift check, Playwright + axe, docker build no-push, npm audit policy), `.github/workflows/deploy.yml` (workflow_dispatch only, preflight refuses unless DEPLOY_ENABLED=true + config), `.github/dependabot.yml`. Evidence: YAML parsed with js-yaml (scratch script) OK. Not executed on GitHub.
- `deploy/backup.sh`, `deploy/restore.sh`, `deploy/healthcheck.sh`, `deploy/deploy-host.sh`, `deploy/docker-compose.prod.yml`, `deploy/db-roles.sql`, `deploy/monitoring/{prometheus,alerts}.example.yml`. Evidence: `sh -n` all OK; prod compose `config -q` OK; db-roles.sql + backup + restore drill executed against throwaway DBs on the embedded server with PG 18 client tools (roles: kb_app DDL denied, kb_backup read-only; restore VERIFIED 45 tables; refusal on non-empty target; manifest mismatch and checksum tamper detected; retention deleted only old files beyond MIN_KEEP). Throwaway DBs and roles dropped afterwards.
- `engineering/SECURITY_REVIEW.md` pass 1 (design).
- `npm audit`: root 0 vulns; backend 4 high (all via `prisma` CLI 7.10.1 -> mysql2/effect; fix only in Prisma 8 RC), 19 moderate (jest/glob dev tooling).

- CI updated per TL/A02: UTF8 Postgres (initdb args + db-create.mjs), test:db, db:seed x2, db:seed:dev, QA suites with per-run synthetic passwords. Local simulation of the CI DB steps on kb_a10: create UTF8 + migrate deploy + drift check (exit 0) + seed twice (exit 0) + test:db 25/25 pass.
- NEXT_OUTPUT=standalone build arg in Dockerfile (TL opt-in). Docs written: LOCAL_SETUP_GUIDE, ENVIRONMENT_VARIABLES, CI_CD_DOCUMENTATION, DEPLOYMENT_GUIDE (incl. monitoring + incident runbook), BACKUP_AND_RECOVERY. Root .env.example rewritten.

## In progress
- Security pass 2 (late), env var rescan.

## Next
2. Late pass: re-read status files of A01-A09, scan code for env vars (`process.env`, `*Env` config classes, `.env.example` files) and update ENVIRONMENT_VARIABLES.md + compose/CI env.
3. Security pass 2 -> SECURITY_REVIEW.md + DEFECTS.md (FS-xxx). Known so far: D-1 rate limiting keyed on the Next server IP (High).
4. Re-check Playwright @a11y tagging in e2e/ (CI a11y step uses `--grep @a11y`).
5. Retry (first attempt failed on A08 mid-work missing module review-form): build Next with NEXT_DIST_DIR=.next-a10 to confirm Docker build assumptions, then delete .next-a10.

## Requests made
- none yet

## Blockers
- B1 Docker daemon not running: images/compose cannot be built or run here; static validation only.
