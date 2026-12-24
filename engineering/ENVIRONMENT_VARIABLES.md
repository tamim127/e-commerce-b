# Environment variables

Collected from the code (`process.env.*` reads, the `CoreEnv` and module env classes in `backend/src/**/**.config.ts`,
`next.config.ts`, `src/config/env.ts`, `src/app/api/**`, `backend/prisma/**`, `backend/scripts/**`, `e2e/support/**`)
and cross-checked with `.env.example` (root, A10) and `backend/.env.example` (A01). Last scan: 2026-12-23 (end of run). REDIS_URL and SSLCOMMERZ_* / PAYMENT_CALLBACK_BASE_URL follow D11/D12. Rescan 2026-12-23 (A10, pass 2): names confirmed against the code that reads them (`backend/src/config/app.config.ts`, `backend/src/modules/payments/providers/sslcommerz.provider.ts`); `backend/.env.example` (A05/A01) did not list the SSLCommerz block yet at the time of this rescan.

Legend: **Side** web = Next.js server/build, browser = inlined into client JS, api = NestJS, tool = scripts/CLI/tests.
**Req** R = required, O = optional (default applies), P = required in production only. **Secret** Y = treat as secret
(platform secret store / owner-only env file; never commit, never log, never `NEXT_PUBLIC_`).
Per-environment columns: dev = local, test = CI/e2e, stg/prod = staging/production.

## Storefront + admin (repo root)

| Variable | Side | Req | Secret | Default | dev | test (CI) | stg / prod | Notes |
|---|---|---|---|---|---|---|---|---|
| `NEXT_PUBLIC_APP_MODE` | browser, build | O | N | `demo` | `demo` or `production` | both are built | `production` | `production` disables every simulation; needs the API |
| `NEXT_PUBLIC_SITE_URL` | browser, build | P | N | - | `http://localhost:3000` | `https://example.test` | real https origin | canonical URLs, sitemap, robots, OG |
| `API_INTERNAL_URL` | web, **build + runtime** | P | N | - (no backend) | `http://localhost:4000` | `http://localhost:4109` (E2E) | in-network API URL, e.g. `http://api:4000` | rewrites `/api/v1/*`, `/media/*` are compiled at build time: pass as build arg AND runtime env |
| `STOREFRONT_REVALIDATE_SECRET` | web runtime | O | **Y** | - (endpoint returns 503) | any 16+ chars | optional | 32+ random chars | must equal the API's value |
| `NEXT_PUBLIC_ERROR_REPORT_URL` | browser, build | O | N | - (console only) | empty | empty | HTTPS collector | client error beacon (`src/lib/monitoring.ts`) |
| `NEXT_PUBLIC_SUPPORT_PHONE`, `_SUPPORT_EMAIL`, `_SUPPORT_HOURS`, `_ADDRESS`, `_PICKUP_STORE` | browser, build | O | N | hidden | - | - | business facts (UNCONFIRMED, B4) | shown only when set |
| `NEXT_PUBLIC_FACEBOOK_URL`, `_INSTAGRAM_URL`, `_YOUTUBE_URL` | browser, build | O | N | hidden | - | - | business | |
| `NEXT_PUBLIC_FLASH_SALE_START`, `_END` | browser, build | O | N | hidden | - | - | optional | ISO 8601 with offset |
| `NEXT_OUTPUT` | build | O | N | default output | empty | empty | `standalone` (Dockerfile default) | opt-in standalone server |
| `NEXT_DIST_DIR` | build/run | O | N | `.next` | `.next-aNN` for isolated runs | `.next-production` | unset | |
| `DEMO_FEED_URL` | web | O | N | - | test fixture only | fixture | never | demo mode only |
| `API_BASE_URL` | web | - | N | - | - | - | - | legacy, read into `ENV.apiBaseUrl` but unused; leave empty |
| `NODE_ENV` | web | - | N | set by Next | | | `production` (image) | enables CSP header in `next.config.ts` |
| `PORT`, `HOSTNAME` | web runtime | O | N | 3000, 0.0.0.0 (image) | | | | standalone `server.js` / `next start` |
| `NEXT_TELEMETRY_DISABLED` | build/run | O | N | - | | `1` | `1` | |

## API (`backend/`)

| Variable | Req | Secret | Default | dev | test | stg / prod | Notes / owner |
|---|---|---|---|---|---|---|---|
| `NODE_ENV` | O | N | `development` | `development` | `test` | `production` | changes cookie Secure, Swagger, pretty logs defaults (A01) |
| `PORT` | O | N | 4000 | 4000 | 4109 (E2E) | 4000 | |
| `DATABASE_URL` | **R** | **Y** (password) | - | embedded `...@localhost:54329/kb_dev` | CI service / `kb_aNN` | role `kb_app` (DML only, `deploy/db-roles.sql`) | migrations use a different URL (migrate job, role `kb_migrator`) |
| `WEB_ORIGIN` | O | N | `http://localhost:3000` | `http://localhost:3000` | `http://localhost:3209` | exact public origin(s), comma separated | CORS + CSRF Origin check |
| `APP_URL` | O | N | `http://localhost:3000` | same | same | public https origin | links in emails |
| `COOKIE_SECURE` | O | N | true in production | `false` | unset | **unset/true** | never false over https |
| `COOKIE_DOMAIN` | O | N | host-only | empty | empty | empty unless subdomains must share | (A03) |
| `SESSION_IDLE_DAYS` / `SESSION_ABSOLUTE_DAYS` | O | N | 30 / 90 | | | contract values | customers (A03) |
| `STAFF_SESSION_IDLE_HOURS` / `STAFF_SESSION_ABSOLUTE_DAYS` | O | N | 8 / 7 | | | 8 / 7 | staff/admin = any role other than `customer`; existing longer staff sessions are cut to this at the next request (H4) |
| `AUTH_LOCKOUT_FAILURES` / `_WINDOW_MINUTES` | O | N | 10 / 15 | | | 10 / 15 | failed logins per ACCOUNT (any IP) before logins for that email get 429 until the window ends |
| `AUTH_IP_FAILURE_LIMIT` / `_WINDOW_MINUTES` | O | N | 30 / 10 | | | 30 / 10 | failed logins per IP (IPv6 /64) across ALL emails: credential stuffing |
| `TRUST_PROXY` | O | N | `false` | `false` | `false` | `1` behind TLS proxy -> Next -> API (see DEPLOYMENT_GUIDE "Client IP") | wrong value = shared rate-limit bucket or spoofable IP |
| `LOG_LEVEL` | O | N | `info` | `info`/`debug` | `warn` | `info` | |
| `LOG_PRETTY` | O | N | false | `true` optional | false | false (ignored in production) | needs dev dep pino-pretty |
| `SWAGGER_ENABLED` | O | N | off in production | on | on | **off** (or behind auth at the proxy) | |
| `THROTTLE_ENABLED` | O | N | true | true | true | **true** | `RATE_LIMIT_ENABLED` = deprecated alias |
| `THROTTLE_GLOBAL_LIMIT` / `_TTL_MS` | O | N | 120 / 60000 | | may be raised for sweeps | contract | |
| `INTERNAL_API_SECRET` (api **and** web) | O | **Y** | unset = feature off | optional, 32-256 chars | unset | generated 32-256 chars, SAME value in `api.env` and `web.env` | D15: web sends it as `X-Internal-Caller` on cached public catalogue GETs; API counts them in the internal bucket. Server-only on web: never `NEXT_PUBLIC_*`, never a build arg. Validated at boot (no whitespace) |
| `THROTTLE_INTERNAL_LIMIT` | O | N | 3000 | | | 3000 (tune with traffic) | D15: requests per `THROTTLE_GLOBAL_TTL_MS` window per route for the shared internal-caller bucket (all web servers together) |
| `THROTTLE_AUTH_LIMIT` / `_TTL_MS` | O | N | 5 / 60000 | | | contract | per IP+email (A03) |
| `TRACK_ORDER_LIMIT` | O | N | 10 | | | 10 | per 10 min per IP (A05) |
| `THROTTLE_ORDER_LIMIT` / `_TTL_MS` | O | N | 10 / 600000 | | raise for sweeps | 10 / 600000 | `POST /orders` per IP (IPv6 /64) |
| `ORDER_CONTACT_LIMIT` / `ORDER_CONTACT_WINDOW_MINUTES` | O | N | 6 / 60 | | raise for sweeps | 6 / 60 | order attempts per phone and per email |
| `THROTTLE_COUPON_LIMIT` / `_TTL_MS` | O | N | 10 / 600000 | | | 10 / 600000 | `POST /cart/coupon` per IP |
| `THROTTLE_CART_ADD_LIMIT` / `_TTL_MS` | O | N | 60 / 60000 | | | 60 / 60000 | `POST /cart/items` per IP |
| `THROTTLE_CART_CREATE_LIMIT` / `_TTL_MS` | O | N | 120 / 3600000 | | | 120 / 3600000 | NEW cookie-less guest carts per IP (rows created). Mobile carrier NAT: raise if real shoppers get 429 |
| `ORDER_JOBS_INTERVAL_MINUTES` | O | N | 5 | | | 5 | expire-unpaid and COD auto-cancel job interval |
| `DB_POOL_MAX` / `DB_POOL_TIMEOUT_MS` | O | N | 30 / 3000 (or `connection_limit` / `pool_timeout` in `DATABASE_URL`) | | | 30; Postgres `max_connections` is 100: leave about 10 for migrate, backup, admin sessions | per API instance |
| `DB_IDLE_TIMEOUT_MS` | O | N | 30000 | | | 30000 | |
| `DB_STATEMENT_TIMEOUT_MS` / `DB_IDLE_IN_TRANSACTION_TIMEOUT_MS` | O | N | 15000 / 30000 | | | 15000 / 30000 | server-side, per connection; 0 = none |
| `DB_POOL_QUEUE_MAX` / `LOAD_SHED_RETRY_AFTER_S` | O | N | 120 / 3 | | | 120 / 3 | load shedding: 503 + Retry-After when more requests wait for a connection (0 = off). Cached public GET hits are never shed, only their misses |
| `DB_MAX_PARALLEL_WORKERS_PER_GATHER` | O | N | 0 | | | 0 | session option on every API connection; parallel workers cost more than they save for storefront queries |
| `WEB_WORKERS` / `WEB_WORKER_HEAP_MB` | O | N | auto (max 2) / 384 | | | 2 / 384 | web container only (scripts/web-cluster.mjs): number of Next processes behind port 3000 and V8 heap cap of each |
| `WEB_MICROCACHE` / `WEB_MICROCACHE_TTL_S` / `WEB_MICROCACHE_STALE_S` | O | N | on / 30 / 300 | | | on / 30 / 300 | web container: in-process cache of anonymous public pages (scripts/web-microcache.cjs); `0` switches it off |
| `HTTP_HANDLER_TIMEOUT_MS` / `HTTP_REQUEST_RECEIVE_TIMEOUT_MS` | O | N | 30000 / 120000 | | | 30000 / 120000 | handler timeout answers 503; receive timeout = Node `server.requestTimeout` |
| `REDIS_COMMAND_TIMEOUT_MS` / `REDIS_BREAKER_FAILURES` / `REDIS_BREAKER_COOLDOWN_MS` | O | N | 500 / 3 / 10000 | | | 500 / 3 / 10000 | Redis-down behaviour: memory fallback, circuit breaker |
| `ALLOW_UNSAFE_PRODUCTION_CONFIG` | O | N | unset | | | **unset** | with `NODE_ENV=production` the API refuses unsafe values (TRUST_PROXY=false, COOKIE_SECURE=false, SWAGGER_ENABLED=true, THROTTLE_ENABLED=false, PAYMENT_SANDBOX_ENABLED=true, localhost APP_URL); `true` is a logged, temporary opt-out |
| `JOBS_ENABLED` | O | N | on (off when `NODE_ENV=test`) | | off | on | background jobs |
| `RETENTION_EXPIRED_TOKENS_DAYS` / `_IDEMPOTENCY_HOURS` / `_GUEST_CARTS_DAYS` / `_EMAIL_OUTBOX_DAYS` / `_TOKEN_MAIL_HOURS` | O | N | 7 / 48 / 30 / 30 / 48 | | | 7 / 48 / 30 / 30 / 48 | purge windows, see `contracts/ops-retention.md` |
| `MEDIA_ALLOWED_IMAGE_HOSTS` | O | N | empty | any https in dev | | **list the image CDN hosts** | admin-entered image URLs: `/media/...` always, remote https only from these hosts (`*.example.com` ok); empty in production = no remote host |
| `MAIL_TRANSPORT` | O | N | `outbox` | `outbox` | `outbox` | `smtp` only once a provider is approved (B5) | |
| `MAIL_FROM` | P (smtp) | N | - | - | - | sender address | |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` | P (smtp) | N | - | - | - | provider | |
| `SMTP_PASS` | P (smtp) | **Y** | - | - | - | provider credential | |
| `ADMIN_EMAIL`, `ADMIN_NAME` | O | N | - | | | only for the one-off `create-admin` CLI | |
| `ADMIN_PASSWORD` | O | **Y** | - | | | one-off CLI input; unset afterwards | env only, never a flag |
| `MEDIA_ROOT` | O | N | `./uploads` | default | default | `/app/uploads` (volume) | served at `/media/*` (A04) |
| `CART_TTL_DAYS` | O | N | module default | | | | (A04) |
| `STOREFRONT_REVALIDATE_URL` | O | N | - (disabled) | `http://localhost:3000/api/revalidate` | - | `http://web:3000/api/revalidate` | (A04) |
| `STOREFRONT_REVALIDATE_SECRET` | O | **Y** | - | | | same as web | 16+ chars |
| `ORDER_NUMBER_PREFIX` | O | N | `KB` | | | business decision (UNCONFIRMED) | (A05) |
| `PAYMENT_COD_ENABLED` | O | N | true | true | true | true | |
| `PAYMENT_SANDBOX_ENABLED` | O | N | false | true (to test online flow) | true (E2E) | **false** | dev-only simulated provider |
| `PAYMENT_SANDBOX_SECRET` | if sandbox | **Y** | - | 16+ chars local | 16+ chars | unset | |
| `PAYMENT_PENDING_TTL_MINUTES` | O | N | 60 | | | | |
| `REDIS_URL` | P | **Y** (if it carries a password) | - (in-memory fallback + startup warning in dev/test) | `redis://localhost:6379/0` (optional) | `redis://localhost:6379/0` (CI service) | managed Redis, `rediss://` with auth; **required** when `NODE_ENV=production` | D11: shared store for rate limits and short-lived counters (A01 RedisModule; A03/A05 limiters) |
| `SSLCOMMERZ_STORE_ID` | O | N | - (gateway disabled) | sandbox test store | empty (no outbound calls in CI) | sandbox test store; live only after B2 | D12 (A05). Provider enabled only when ID and password are set |
| `SSLCOMMERZ_STORE_PASSWORD` | O | **Y** | - | sandbox store password | empty | secret store | D12 |
| `SSLCOMMERZ_SANDBOX` | O | N | `true` | `true` | `true` | `true` (live mode disabled, D12) | `true` = `sandbox.sslcommerz.com`; anything other than `false` counts as sandbox |
| `SSLCOMMERZ_ALLOW_LIVE` | O | N | unset (live refused: `LIVE_NOT_ALLOWED`) | unset | unset | unset until B2 + owner go-live | second switch: live host used only when `SSLCOMMERZ_SANDBOX=false` **and** this is `true` (D12). Not passed by any compose file |
| `PAYMENT_CALLBACK_BASE_URL` | if SSLCommerz | N | none: gateway reports `NOT_CONFIGURED` when unset or not an http(s) URL | `http://localhost:3000` (IPN needs a public tunnel) | - | public https origin | base for success/fail/cancel redirects and the IPN URL sent to SSLCommerz. Gateway enabled only when STORE_ID, STORE_PASSWORD and this are all set (confirmed in code) |
| (future) `BKASH_*`, `NAGAD_*`, `STRIPE_*` | - | **Y** | - | - | - | blocked (B2) | adapters disabled |

Backend error monitoring: there is no `ERROR_REPORT_URL`-style variable in the API. Errors are structured pino logs
(level `error`, with `requestId`); ship stdout to the log platform and alert on them (DEPLOYMENT_GUIDE "Monitoring").
Adding a vendor SDK (e.g. Sentry) would add `SENTRY_DSN` (secret-ish) here.

## Database, seeds and tooling

Every database MUST be UTF8 (Bengali text). `backend/scripts/db-create.mjs` creates UTF8 databases and refuses non-UTF8 ones; the init migration also refuses a non-UTF8 database. Docker/CI Postgres is initialised with `--encoding=UTF8 --locale=C`.

| Variable | Used by | Secret | Notes |
|---|---|---|---|
| `DATABASE_URL` | Prisma CLI (`prisma.config.ts`), seeds, `create-admin` | **Y** | migrate job uses the `kb_migrator` role |
| `SHADOW_DATABASE_URL` | `prisma migrate dev` (A02, dev only), read in `prisma.config.ts` | N | default `postgresql://postgres:postgres@localhost:54329/kb_dev_shadow`; must be UTF8 (create with `db-create.mjs`) |
| `DB_ADMIN_URL` | `scripts/db-create.mjs` | N (local) | default embedded server on 54329 |
| `PGPORT`, `PGDATA_DIR` | `scripts/dev-db.mjs` | N | embedded server port / data dir |
| `SEED_STAFF_PASSWORD`, `SEED_DEV_PASSWORD` | `npm run db:seed:dev` (`prisma/seed-dev.ts`) | **Y** (local) | required by the dev seed (8+ chars, digit + non-digit); dev/demo only; refuses `NODE_ENV=production` |
| `DB_TEST_URL` | `npm run test:db` (`backend/test/db` integrity suite, A02) | N (test) | falls back to `DATABASE_URL`; must be a UTF8 database with migrations applied |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `DB_PORT`, `DB_TEST_PORT`, `API_PORT`, `WEB_PORT` | `docker-compose.yml` | password **Y** outside local | compose defaults are local-only values |

## Backup / deploy scripts (`deploy/`)

| Variable | Script | Secret | Notes |
|---|---|---|---|
| `DATABASE_URL` | backup.sh | **Y** | `kb_backup` role; prefer `~/.pgpass` |
| `TARGET_DATABASE_URL`, `ALLOW_NON_EMPTY_TARGET`, `APP_ROLE` | restore.sh | **Y** | |
| `BACKUP_PASSPHRASE` | backup.sh, restore.sh, local-tunnel/backup.ps1 | **Y** | required: backups are encrypted (openssl aes-256-cbc); keep a copy in a password manager. `BACKUP_ALLOW_PLAINTEXT=1` = explicit test-only opt-out |
| `OFFSITE_DIR`, `KEEP_DAILY` (7), `KEEP_WEEKLY` (4) | backup.sh, local-tunnel/backup.ps1 | N | second drive / synced folder; daily + weekly retention |
| `KB_APP_PASSWORD`, `KB_MIGRATOR_PASSWORD`, `KB_BACKUP_PASSWORD` | local-tunnel (compose, new-env.ps1, apply-db-roles.ps1) | **Y** | least-privilege Postgres roles (db-roles.sql); the API/seed use kb_app, only `migrate` uses kb_migrator |
| `SEED_DEMO_CATALOGUE=1` | backend/prisma/seed-dev.ts | N | explicit confirmation required to load demo data; never with NODE_ENV=production; not used by the live compose |
| `BACKUP_DIR`, `RETENTION_DAYS`, `MIN_KEEP`, `BACKUP_UPLOAD_CMD`, `PG_BIN` | backup.sh | N | `MIN_KEEP` is the legacy name of `KEEP_DAILY`; `RETENTION_DAYS` is ignored |
| `REGISTRY`, `ENVIRONMENT`, `IMAGE_TAG`, `RUN_MIGRATIONS` | deploy-host.sh, docker-compose.prod.yml | N | |
| `HEALTH_RETRIES`, `HEALTH_DELAY`, `HEALTH_TIMEOUT` | healthcheck.sh | N | |

## E2E (Playwright, A09)

`E2E_BASE_URL`, `E2E_API_URL`, `E2E_MODE` (`production`/`demo`), `E2E_API_PORT` (4109), `E2E_WEB_PORT` (3209),
`E2E_DB_NAME` (`kb_a09`), `E2E_DB_SERVER`, `E2E_DATABASE_URL`, `E2E_WORKERS`, `E2E_RUN_ID`, `E2E_KEEP_DB`,
`E2E_KEEP_BUILDS`, `E2E_SKIP_API_BUILD`, `E2E_SKIP_WEB_BUILD`, `CI`. None are secrets.

## GitHub Actions (deploy.yml, per GitHub Environment)

Variables: `DEPLOY_ENABLED` (`true` to allow deploys), `REGISTRY`, `PUBLIC_URL`, `API_INTERNAL_URL`, `DEPLOY_HOST`,
`DEPLOY_USER`, `DEPLOY_PATH`, `NEXT_PUBLIC_ERROR_REPORT_URL`.
Secrets: `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `REGISTRY_USERNAME`, `REGISTRY_PASSWORD`.
Application secrets (DB passwords, SMTP, revalidate secret) live only in owner-only env files on the host
(`api.env`, `migrate.env`, `backup.env`), or in the platform's secret manager - never in GitHub variables or logs.

## Environment separation rules

1. Each environment has its own database, its own roles/passwords and its own secrets; nothing is shared between staging and production.
2. Production: `NODE_ENV=production`, `REDIS_URL` set (shared limiter store), `PAYMENT_SANDBOX_ENABLED=false`, `SWAGGER_ENABLED` unset/false, `THROTTLE_ENABLED=true`, `COOKIE_SECURE` unset/true, `MAIL_TRANSPORT=smtp` only after B5 is resolved, `seed-dev.ts` never run.
3. Secrets rotate on staff changes and at least yearly; rotating `STOREFRONT_REVALIDATE_SECRET` needs api + web restarted together.
4. Never put a secret in a `NEXT_PUBLIC_*` variable or a Docker build arg (build args are visible in image history).
