# Local setup guide

Two ways to run KroyBela locally. Path B (no Docker) is the one verified on the development machine; Path A
(Docker Compose) is validated statically (`docker compose config`) but has not been run there because the Docker
daemon is unavailable (blocker B1).

| Part | Where | Default port |
|---|---|---|
| Storefront + admin dashboard (`/admin`) | repo root, Next.js 16 | 3000 |
| API | `backend/`, NestJS 11 | 4000 |
| Database | PostgreSQL 17 | 5432 (Docker) / 54329 (embedded) |
| Rate-limit store | Redis 7.4 (D11) | internal only in compose; optional locally (in-memory fallback outside production) |

Prerequisites: Node.js 24 (CI uses 24; Next 16 needs >= 20.9, Prisma 7 >= 20.19), npm 10+, Git.
Path A additionally: Docker Engine / Desktop with Compose v2.

> All accounts are synthetic (`*@example.test`). Mail is captured in the `email_outbox` table (`MAIL_TRANSPORT=outbox`),
> never sent. Payments: Cash on Delivery and the dev-only `sandbox` provider; no real payment is possible.

---

## Path A: Docker Compose (full stack in containers)

```bash
cp .env.example .env    # optional; compose reads .env for overrides (see the variables at the top of docker-compose.yml)
docker compose up -d --build              # db + redis -> migrate (one-off, exits) -> api -> web
docker compose ps                         # api and web should become "healthy"
```

- Storefront: http://localhost:3000 - Admin: http://localhost:3000/admin - API: http://localhost:4000 (Swagger UI http://localhost:4000/api/docs)
- Port 3000 taken? `WEB_PORT=3300 docker compose up -d` and set `WEB_ORIGIN`/`APP_URL`/`NEXT_PUBLIC_SITE_URL` to the same origin (the web image must be rebuilt: `NEXT_PUBLIC_*` are build-time).
- The compose web image is built in `production` mode against `http://api:4000`. For the self-contained demo storefront set `NEXT_PUBLIC_APP_MODE=demo` in `.env` and rebuild.

Demo data and an admin login (development only):

```bash
# in .env: SEED_STAFF_PASSWORD=<choose one>  SEED_DEV_PASSWORD=<choose one>   (8+ chars, a digit and a non-digit)
docker compose --profile seed run --rm seed
# then sign in at /login as admin@example.test with SEED_STAFF_PASSWORD
```

Other commands:

```bash
docker compose up -d db                              # database only (run api/web on the host, Path B steps 3-5, with
                                                     # DATABASE_URL=postgresql://kroybela:kroybela_dev_only@localhost:5432/kroybela)
docker compose run --rm migrate                      # apply new migrations
docker compose logs -f api                           # JSON logs (pino)
docker compose exec api node dist/modules/users/cli/create-admin.js --email owner@example.test --name "Owner"
                                                     # needs -e ADMIN_PASSWORD=... (env only, never a flag)
docker compose --profile test up -d db-test          # disposable test DB on 127.0.0.1:54330 (RAM only)
docker compose -f docker-compose.test.yml up --build --abort-on-container-exit --exit-code-from api-e2e
                                                     # backend unit + e2e tests fully in containers
docker compose down                                  # stop, keep data;  `docker compose down -v` deletes the DB volume
```

Backup of the compose database: `docker compose exec db pg_dump -U kroybela -Fc kroybela > deploy/backups/local.dump`
or run `deploy/backup.sh` from the host with the compose `DATABASE_URL` (see BACKUP_AND_RECOVERY.md).

---

## Path B: no Docker (embedded PostgreSQL) - verified path

### 1. Install

```bash
npm ci                     # repo root (storefront + admin, Playwright, Vitest)
cd backend && npm ci       # API
npx prisma generate        # Prisma client -> backend/src/generated/prisma
```

### 2. Database (embedded PostgreSQL 17, no Docker)

```bash
cd backend
npm run db:dev             # foreground; keeps running; data in backend/.pgdata; port 54329 (PGPORT to change)
```

In a second terminal:

```bash
cd backend
node scripts/db-create.mjs kb_dev                     # creates a UTF8 database (required for Bengali text)
cp .env.example .env                                  # DATABASE_URL already points at kb_dev on 54329
npx prisma migrate deploy                             # apply migrations
npm run db:seed                                       # reference data: roles, permissions, shipping, settings skeleton
SEED_STAFF_PASSWORD='<choose>' SEED_DEV_PASSWORD='<choose>' npm run db:seed:dev   # demo catalogue + synthetic accounts (dev only)
```

**The database MUST be UTF8** (Bengali text); Docker Compose initialises Postgres with UTF8. A database created with plain `CREATE DATABASE` on the embedded server is WIN1252 on Windows and cannot store
Bengali; always use `scripts/db-create.mjs` (see `engineering/SCHEMA_READY.md`).

### 3. API

Optional Redis (D11): `docker run -d --name kb-redis -p 127.0.0.1:6379:6379 redis:7.4-alpine` and `REDIS_URL=redis://localhost:6379/0` in `backend/.env`. Without `REDIS_URL` the API uses in-memory limiters (dev/test only; production refuses to start without it).


```bash
cd backend
npm run start:dev          # watch mode on http://localhost:4000 ; Swagger: http://localhost:4000/api/docs
# production-like: npm run build && npm start
curl http://localhost:4000/health/ready                # {"status":"ok","checks":{"database":{"status":"up",...}}}
```

### 4. Storefront + admin

```bash
# repo root, .env.local:
#   NEXT_PUBLIC_APP_MODE=production
#   NEXT_PUBLIC_SITE_URL=http://localhost:3000
#   API_INTERNAL_URL=http://localhost:4000
npm run dev                # http://localhost:3000 ; admin at http://localhost:3000/admin
```

Demo mode (no backend at all, the original QA'd storefront): leave `NEXT_PUBLIC_APP_MODE` unset/`demo` and `API_INTERNAL_URL` empty.

### 5. Admin account

Development: `admin@example.test` from `seed-dev.ts` (password = `SEED_STAFF_PASSWORD`).
Any environment (production bootstrap):

```bash
cd backend
ADMIN_PASSWORD='<12+ chars, upper, lower, digit, symbol>' npx tsx src/modules/users/cli/create-admin.ts --email owner@example.test --name "Owner Name"
```

Role accounts for permission testing: `catalog-manager@`, `order-manager@`, `support@example.test` (staff password), `customer@example.test` (`SEED_DEV_PASSWORD`).

---

## Tests

| What | Command | Needs |
|---|---|---|
| Frontend unit (Vitest, demo mode) | `npm test` (root) ; coverage `npx vitest run --coverage` | nothing |
| Frontend lint / types | `npm run lint` ; `npx tsc --noEmit` | nothing |
| Backend unit (Jest) | `cd backend && npm test` ; coverage `npm run test:cov` | nothing |
| Backend lint / format / types | `npm run lint` ; `npm run format:check` ; `npm run typecheck` | nothing |
| Database integrity suite (A02) | `DB_TEST_URL=postgresql://postgres:postgres@localhost:54329/kb_test_local npm run test:db` (after migrate deploy on that DB) | embedded or Docker Postgres, UTF8 |
| Backend e2e (Jest + supertest, real DB) | `node scripts/db-create.mjs kb_test_local --drop && DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_test_local npx prisma migrate deploy && DATABASE_URL=... npm run test:e2e` | embedded or Docker Postgres |
| Full-stack E2E + axe (Playwright) | `npx playwright install chromium` once, then `npx playwright test --project=chromium-desktop` | Postgres on 54329 (or `E2E_DB_SERVER`); the global setup builds and starts API 4109 + web 3209 itself and stops them afterwards |
| Accessibility only | `npx playwright test --grep @a11y --project=chromium-desktop` | as above |
| Against running servers | `E2E_BASE_URL=http://localhost:3000 E2E_API_URL=http://localhost:4000 npx playwright test` | servers up |
| Production build | `npm run build` (root) ; `cd backend && npm run build` | nothing |
| Containers (CI parity) | `docker compose -f docker-compose.test.yml up --build --abort-on-container-exit --exit-code-from api-e2e` | Docker |

Reports: Playwright HTML/JSON, traces and screenshots under `qa-reports/fullstack/artifacts/run-<timestamp>/`.

## Troubleshooting

- `Invalid environment configuration (core)`: the API lists every missing/invalid variable at boot; compare with `backend/.env.example`.
- `NOT_READY` from `/health/ready`: database unreachable; check `DATABASE_URL` and that `npm run db:dev` (or the `db` container) is running.
- 403 `ORIGIN_MISMATCH` on POST requests: `WEB_ORIGIN` in the API must equal the browser origin exactly (scheme + host + port).
- Logged in but cookie not kept over plain http: set `COOKIE_SECURE=false` locally (never in production).
- 429 during local test sweeps: raise `THROTTLE_GLOBAL_LIMIT` locally (never in production).
- Prisma "encoding" error on migrate: the database is not UTF8; recreate it with `scripts/db-create.mjs <name> --drop`.
