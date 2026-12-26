# CI/CD documentation

Files: `.github/workflows/ci.yml` (verification), `.github/workflows/deploy.yml` (manual deployment, prepared and
NOT activated), `.github/dependabot.yml`, `Dockerfile`, `backend/Dockerfile`, `docker-compose*.yml`, `deploy/**`.

Status: workflows are YAML-validated (js-yaml) and reviewed; they have **not run on GitHub** from this machine
(no push allowed). The commands each job runs were executed locally where possible (see "Local evidence").

## ci.yml: triggers and global settings

| Setting | Value | Why |
|---|---|---|
| Triggers | `pull_request`, `push` to `main`, weekly `schedule` (Mon 03:00 UTC), `workflow_dispatch` | PR gate + main health + weekly deep run |
| Permissions | `contents: read` | least privilege; no job needs write |
| Concurrency | `ci-<workflow>-<ref>`, cancel in progress for PRs only | saves minutes; main runs always complete |
| Node | 24 (matches local dev; `actions/setup-node` with npm cache keyed on each lockfile) | |
| Timeouts | 10-45 min per job | hung jobs fail fast |
| Secrets | none | CI uses only throwaway service-container credentials and `example.test` URLs |

## Jobs

| Job | Steps | Blocking |
|---|---|---|
| `frontend` | `npm ci` -> ESLint -> `npm run typecheck` (`next typegen` route types, then `tsc`) -> Vitest with v8 coverage (artifact `coverage-frontend`) -> `next build` demo mode -> `next build` production mode (`NEXT_DIST_DIR=.next-production`, `API_INTERNAL_URL` set so rewrites compile; succeeds without a reachable API: catalogue reads defer to request time) | yes |
| `backend` | `npm ci` -> `prisma generate` -> `prisma validate` -> `tsc` -> ESLint -> Prettier check -> Jest unit + coverage (artifact `coverage-backend`) -> `nest build` | yes |
| `backend-e2e` | Postgres 17 + Redis 7.4 services (`REDIS_URL`) -> `npm ci` -> `prisma generate` -> `db-create.mjs kb_test` (enforces UTF8) -> **`prisma migrate deploy`** (same command as deployments) -> drift check (`prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`; fails when a schema change has no migration) -> reference seed twice (proves idempotency) -> `npm run test:db` (A02 integrity suite) -> module e2e suites (`test:e2e` excluding `test/db`, `test/qa`; they truncate the DB themselves) -> re-seed reference + dev (per-run synthetic passwords from `github.run_id`) -> A09 QA contract + permission matrix (`jest -c test/qa/jest-qa.config.cjs`) | yes |
| `e2e` | needs frontend+backend; Postgres 17 + Redis 7.4 services; installs root + backend; `prisma generate`; Playwright browsers (cached); A09's global setup creates `kb_a09`, migrates, seeds (reference + dev), builds and starts API 4109 + production web 3209, stops them after. PR/push: `chromium-desktop` + `chromium-mobile`; weekly: all 4 projects (adds Firefox, WebKit). Then the axe run: `npx playwright test e2e/a11y --project=chromium-desktop`, reusing the builds (`E2E_KEEP_BUILDS=1`, `E2E_SKIP_*_BUILD=1`). Artifacts `playwright-artifacts` (HTML + JSON reports, traces, screenshots, videos, server logs) kept 14 days, uploaded even on failure | yes |
| `docker` | `docker compose config` for both compose files; Buildx builds of API runtime, API migrate and web images, **never pushed**, GHA layer cache | yes |
| `audit` | `npm audit --omit=dev --audit-level=high` for root and backend (production dependencies, BLOCKING on every run; backend adds `--omit=optional`, see FS-103); full tree report-only | blocking |
| `secret-scan` | gitleaks 8.21.2 over the full git history, config `.gitleaks.toml` | blocking |
| `sast` | semgrep 1.99.0, rulesets `p/ci` + `p/typescript`, fails on ERROR severity, ignore list `.semgrepignore` | blocking |
| `docker` (trivy step) | trivy 0.58.2 on the built API and web images, HIGH/CRITICAL fixable vulnerabilities | blocking |

### npm audit policy (decision)

- **Pull requests / pushes: report-only** (`continue-on-error`, result in the job summary). Advisories are published
  independently of code changes; a new advisory in a dev tool must not block unrelated work, and many cannot be
  fixed without a major upgrade.
- **Weekly scheduled run: blocking.** A high/critical advisory turns the scheduled workflow red, which notifies
  maintainers. Dependabot opens the fix PRs (`.github/dependabot.yml`: npm root + backend, GitHub Actions, Docker
  base images; weekly; minor/patch grouped).
- Accepted at the time of writing (2026-12-23): backend `prisma@7.10.1` CLI pulls `mysql2` (SQL injection under
  `NO_BACKSLASH_ESCAPES`, MySQL only) and `effect` (ReDoS in a schema helper): **4 high**, fix only in Prisma 8 RC.
  Not reachable at runtime (Postgres driver adapter; the CLI runs only in the migrate job on trusted input).
  19 moderate in Jest/glob dev tooling. Root: 0. Re-evaluate when Prisma 8 is stable. Details: SECURITY_REVIEW.md.

## Required repository settings (owner action)

1. Branch protection on `main`: require PRs, require status checks `frontend`, `backend`, `backend-e2e`, `e2e`, `docker`; dismiss stale approvals; no force pushes.
2. Actions: "Read repository contents" default token permission; require approval for workflows from first-time contributors.
3. Optional hardening: pin third-party actions to commit SHAs (Dependabot keeps them updated); enable secret scanning + push protection; enable CodeQL default setup.

## Deployment pipeline (deploy.yml)

`workflow_dispatch` only, inputs: `environment` (development/staging/production), `ref` (SHA or tag),
`run_migrations` (default true), `rollback_to` (optional image tag).

1. **preflight** (runs in the target GitHub Environment): refuses unless the environment variable `DEPLOY_ENABLED=true`
   and every required variable/secret exists; `PUBLIC_URL` must be https; production accepts only commits on `main`;
   the commit must have a successful `ci.yml` run. **As committed, nothing is configured, so every run stops here.**
2. **build**: builds and pushes `kroybela-api:<sha>`, `kroybela-api-migrate:<sha>`, `kroybela-web:<env>-<sha>`
   (web is per environment because `NEXT_PUBLIC_*` and rewrites are baked in), with provenance + SBOM.
3. **deploy** (GitHub Environment gate: production has required reviewers = manual approval): copies `deploy/*.sh` and
   `docker-compose.prod.yml` to the host over SSH with a pinned host key, runs `deploy-host.sh <sha>`:
   pre-migration `backup.sh` -> `prisma migrate deploy` (migrate image, `kb_migrator` role) -> `docker compose up -d api web`
   -> `healthcheck.sh` on the host -> on failure containers return to the previous tag automatically -> public health check.
4. **rollback**: run the workflow with `rollback_to=<previous sha>`: skips build and migrations, redeploys those images.

The reference target is a single Docker host (`deploy/docker-compose.prod.yml`). For Kubernetes or a PaaS, keep
preflight and build, and replace the deploy job's SSH steps; the order (backup -> migrate job -> rollout -> health ->
rollback) stays the same.

## Images

| Image | Dockerfile | Base | User | Notes |
|---|---|---|---|---|
| `kroybela-web` | `/Dockerfile` | `node:24-bookworm-slim` | `node` | build args: `NEXT_PUBLIC_*`, `API_INTERNAL_URL`, `NEXT_OUTPUT=standalone` (default); runtime runs `server.js` (standalone) or `next start` (fallback); healthcheck `GET /robots.txt`; files root-owned read-only, only `.next/cache` writable |
| `kroybela-api` | `backend/Dockerfile` target `runtime` (default) | same | `node` | `npm ci --omit=dev` minus the lockfile's `devOptional` tree (Prisma CLI, FS-103); `dist/` only; healthcheck `GET /health`; never migrates on boot; `/app/uploads` volume |
| `kroybela-api-migrate` | `backend/Dockerfile` target `migrate` | same | `node` | full deps + Prisma CLI + openssl; default command `prisma migrate deploy`; also runs `db:seed`, `create-admin` via tsx, and the containerised tests |

FS-103 (fixed 2026-12-23): `npm ci --omit=dev` (and `--omit=peer`, tried: no effect) still installs the `prisma` CLI
because it is an optional peer of `@prisma/client`; npm marks that tree `devOptional`. The prod-deps stage deletes
those 121 packages after the install (`--omit=optional` is not used: it would drop `@node-rs/argon2-linux-*`).
Result: runtime image 858 MB -> 537 MB, `node_modules` 395 MB -> 155 MB, no `prisma`/`mysql2`/`effect`; API boots healthy.

## Local evidence (2026-12-23)

- `docker compose -f docker-compose.yml --profile test --profile seed config -q`, `docker compose -f docker-compose.test.yml config -q`, and `deploy/docker-compose.prod.yml` config: OK.
- YAML parse of both workflows, dependabot, compose and monitoring files: OK.
- `sh -n` on all `deploy/*.sh`: OK. backup/restore/db-roles executed against throwaway databases: OK (BACKUP_AND_RECOVERY.md).
- Image builds and the GitHub run itself: **not verified** (no Docker daemon, no push). Superseded below.

### Docker Desktop run (2026-12-23, A10, compose project `kroybela-a10`, ports 4110/54331)

- `docker build --target runtime ./backend` (FS-103 fix): OK; `prisma` absent; argon2 linux binaries present; runs as uid 1000.
- `docker compose -p kroybela-a10 up -d --no-build db redis migrate api`: db/redis healthy, migrate exit 0, api healthy; `GET /health/ready` = database up, redis up.
- `docker compose -p kroybela-a10 --profile seed run --rm seed` (throwaway SEED_* passwords from the shell): `seed: ok (permissions=24, roles=5, shippingMethods=3, settings=17)`, `seed-dev: ok (products=24, variants=56, newReviews=72, coupons=3, accounts=5)`; second run idempotent (newReviews=0); `GET /api/v1/products` 200 with Bengali names; staff login 200. Then `down -v` (only the `kroybela-a10_*` volumes created by this run).
- `docker-compose.test.yml` now mirrors the CI backend-e2e job step by step: `docker compose -p kroybela-a10-test -f docker-compose.test.yml up --no-build --abort-on-container-exit --exit-code-from api-e2e` exit 0 (unit 351 pass, test:db 25/25, e2e 124 pass, QA 42 pass; skips are opt-in suites).
- Workflows: actionlint not available offline (`npx actionlint` has no npm executable; the Docker image was not pulled). js-yaml parse OK for ci.yml, deploy.yml, dependabot.yml; job `needs` references, step `uses`/`run` shape and `steps.<id>` references checked by script; manual logic review in SECURITY_REVIEW pass 2 (P2-4) and status file.
