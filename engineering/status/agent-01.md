# Agent 01 status (Backend architect)

## Done
- **PRIORITY 1 DELIVERED (2026-12-23)**:
  - `src/config/` (CoreEnv validation, fail fast; `appConfig`/`AppConfig`; `defineModuleConfig()` for module keys)
  - `src/app.setup.ts` `configureApp(app)` (helmet, cookie-parser, CORS incl. `X-Order-Token`, prefix `api/v1` excl. `health`, `health/ready`, `media/{*path}`; ValidationPipe -> VALIDATION_FAILED; AllExceptionsFilter; request id; pino; Swagger `/api/docs` + `/api/docs-json`; shutdown hooks)
  - `src/main.ts` (`rawBody: true`), `src/app.module.ts` (add modules to the `features` array, one line each; `// prettier-ignore` keeps it one-per-line)
  - `modules/health`, `test/helpers` (`createTestApp({ env?, override?, imports? })`, `truncateAll`, `createAgent`)
- **PRIORITY 2 DELIVERED**:
  - AuditModule (global) `AuditService.record(entry, tx?)`, `auditContext(req)`
  - `common/idempotency.service.ts` (global), `hashRequest`, `requireIdempotencyKey`
  - `common/money.ts`, `common/pagination.ts`, `common/transforms.ts`, `common/error-codes.ts`, `common/throttle.ts` (`@AuthThrottle()`)
  - Throttle env keys (A09 request): `THROTTLE_ENABLED`, `THROTTLE_GLOBAL_LIMIT/TTL_MS`, `THROTTLE_AUTH_LIMIT/TTL_MS`; `rateLimit` kept as deprecated alias (A03's auth.config reads it)
  - `backend/eslint.config.mjs`, `backend/.prettierrc`, `backend/.env.example` (all keys incl. other modules')
  - `backend/tools/export-openapi.ts` (ts-node + tsconfig-paths; verified: 51 paths exported)
  - Docs: `engineering/contracts/api-foundation.md`, `engineering/API_DOCUMENTATION.md`
- TL requests done (marked in DECISION_LOG): A05 rawBody + X-Order-Token; A09 throttle env.
- Evidence (2026-12-23):
  - `npx jest --config jest.config.cjs src/common src/config src/modules/audit` -> 7 suites, 76/76 pass
  - `DATABASE_URL=.../kb_a01 npx jest --config test/jest-e2e.config.cjs --runInBand test/foundation.e2e-spec.ts` -> 24/24 pass (with A03 + A06 modules registered)
  - `npx eslint <my files>` clean, `npx prettier --check <my files>` clean, `npx tsc --noEmit` clean

- Later TL requests done: `.env.example` documents SEED_DEV_PASSWORD, SEED_STAFF_PASSWORD, SHADOW_DATABASE_URL, DB_TEST_URL, COOKIE_DOMAIN, SESSION_*, SMTP_* (disabled stub), MAIL_FROM, ADMIN_* (create-admin CLI only); script table in api-foundation.md. kb_a01 recreated as UTF8 + migrations (init, product_name_trgm_search) applied.
- Logs: top-level `requestId` on every request-scoped line; sensitive query values masked (verified on a live server, port 4101, then stopped).
- `tools/boot-check.ts` (boots AppModule + optional extra modules, probes routes).

- **D11 Redis DELIVERED (2026-12-23)**: `REDIS_URL` (required in production, boot fails without it; optional otherwise with a warning), `THROTTLE_KEY_PREFIX`; global `RedisModule`/`RedisService` (`src/common/redis`: `client: Redis | null`, lazy background connect, backoff 100ms*n cap 5s, commandTimeout 1s, QUIT on shutdown, `ping()`); `ResilientThrottlerStorage` (Redis counters via @nest-lab/throttler-storage-redis, falls back to memory per request if Redis errors); `/health/ready` checks Redis (up / disabled / 503 when configured but down); `createTestApp` gives each app a random throttle key prefix. Docs: api-foundation.md 8/8a/10, .env.example.
  - Evidence: unit `npx jest --config jest.config.cjs src/common src/config src/modules/audit` 85/85; `DATABASE_URL=.../kb_a01 npx jest --config test/jest-e2e.config.cjs --runInBand test/foundation-redis.e2e-spec.ts test/foundation.e2e-spec.ts` 31/31 (Redis up, multi-instance shared counters -> 429 on 2nd app, unreachable Redis -> ready 503 + requests still served, disabled -> ready 200).
- A04/A05 .env.example requests: DONE and marked in DECISION_LOG. kb_a01 migrated to schema v3.

## Resume pass (2026-12-23, after Redis)
- **All-module e2e on Redis DB 15** (`DATABASE_URL=.../kb_a01 REDIS_URL=redis://127.0.0.1:6379/15 MEDIA_ROOT=<scratch> npx jest --config test/jest-e2e.config.cjs --runInBand --testPathIgnorePatterns test/db test/qa`): the A05 load error is resolved (all suites load).
  - Run 1: 7 pass, 1 fail, 1 skipped; 120 pass, 1 fail, 2 skipped. Failure: auth.e2e "runs the full journey" got `roles: []` because the `customer` role was missing in kb_a01 (foundation/a06/commerce/orders call `truncateAll` without `except`, which also wipes roles; auth/users only keep them). After `npm run db:seed` on kb_a01: auth.e2e alone 18/18.
  - Run 2 (with FS-101 code): **10 suites: 9 pass, 1 skipped (sslcommerz-live, needs credentials); 124 pass, 2 skipped, 0 fail.**
  - Order-dependency risk (A03): auth/users e2e assume the seeded `customer` role; they fail if a full-truncate suite runs first on the same DB. Fix belongs in A03's specs (seed roles in beforeAll) or TL decides a shared helper.
- **.env.example**: A03 keys (COOKIE_DOMAIN, SESSION_IDLE_DAYS=30, SESSION_ABSOLUTE_DAYS=90, SMTP_HOST/PORT/USER/PASS, MAIL_FROM, ADMIN_EMAIL/NAME/PASSWORD) were already present and match the code defaults; added the A05 SSLCommerz keys (SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD, SSLCOMMERZ_SANDBOX=true, SSLCOMMERZ_ALLOW_LIVE=false, PAYMENT_CALLBACK_BASE_URL; secrets empty). A diff of `env.X` reads in src vs the file now shows no missing key (PAYMENT_PROVIDER_DEFAULT only appears in a doc comment).
- **FS-101 (API side) DONE, DECISION_LOG D14 + Requests (A01 -> A08)**:
  - `src/config/app.config.ts`: TRUST_PROXY validated per token (net.isIP, CIDR prefix range, presets loopback/linklocal/uniquelocal, hop count 0-10); `true` refused when NODE_ENV=production; `isValidTrustProxy()` exported.
  - `src/common/client-ip.ts` (new): `clientIp(req)` (req.ip, ::ffff: normalised) and a one-time warning middleware when XFF arrives with TRUST_PROXY=false; `src/app.setup.ts` registers it and warns at boot in production with `false`.
  - `src/common/throttle.ts` `ClientIpThrottlerGuard` (global guard in `src/app.module.ts`).
  - Tests: `src/config/app.config.spec.ts` (validation cases), `test/client-ip.e2e-spec.ts` 3/3 (TRUST_PROXY=1: right-most XFF used, forged left entry ignored, separate 429 buckets per client; false: XFF ignored).
  - Docs: contracts/api-foundation.md section 8, .env.example TRUST_PROXY comment.
- Checks: `tsc --noEmit` clean; unit 33 suites, 351 pass / 2 skipped; eslint + prettier clean on changed files.
- No servers of mine running; Redis DB 15 only.
- **FS-101 follow-up DONE (D15, internal-caller bucket)**:
  - New env `INTERNAL_API_SECRET` (optional; 32-256 chars, no whitespace; empty = off) and `THROTTLE_INTERNAL_LIMIT` (default 3000) in CoreEnv -> `AppConfig.throttle.internal`; documented in backend/.env.example (secret empty).
  - `src/common/internal-caller.ts`: constant-time secret check (SHA-256 + timingSafeEqual), route-template allowlist of public catalogue GETs; internal only if secret matches AND no X-Forwarded-For AND GET/HEAD AND @Public AND allowlisted route.
  - `ClientIpThrottlerGuard.handleRequest` (src/common/throttle.ts) puts such requests in tracker `internal-caller` with the internal limit; everything else unchanged. Header redacted in logs (`logger.config.ts`), not added to CORS.
  - Tests: `src/common/internal-caller.spec.ts`, `app.config.spec.ts` (secret validation), `test/client-ip.e2e-spec.ts` +4 (internal bucket above per-IP limit then 429; secret ignored with XFF, with wrong secret, on non-allowlisted route).
  - Results: unit 34 suites, 355 pass / 2 skipped; e2e client-ip + foundation + foundation-redis (Redis DB 15) 3 suites, 38/38; tsc, eslint, prettier clean.
  - Request for A08/A10 written in DECISION_LOG (A01 -> A08 (FS-101 follow-up, D15)).

- **FS-002 fixed (pending A09 retest)**: `test/helpers/db.ts` `truncateAll` re-seeds system permissions/roles/grants (ROLES/PERMISSIONS from prisma/seed.ts, idempotent) after truncating; opt-out `{ reseedRoles: false }`; new export `seedRoles(prisma)`. Proof (kb_a01, Redis DB 15, runInBand, fixed-order sequencer in scratch): order A (full-truncate suites first, then auth/users) and order B (reverse alphabetical): both 11 suites, 10 pass + 1 skipped, 130 pass / 2 skipped / 0 fail.
- **FS-003 fixed (pending A09 retest)**: `HTTP_KEEP_ALIVE_TIMEOUT_MS` (65000) / `HTTP_HEADERS_TIMEOUT_MS` (66000, must be greater) in CoreEnv -> `AppConfig.http`; `applyServerTimeouts()` in `configureApp`. Test `test/server-timeouts.e2e-spec.ts` (values; same keep-alive socket reused after 6 s idle). Docs: api-foundation.md section 1 and 12, .env.example. Live demo (A11) not touched; needs an API image rebuild to pick it up.
- Unit after both: 35 suites, 362 pass / 2 skipped. DEFECTS.md FS-002/FS-003 marked FIXED-PENDING-RETEST.

## Next (on resume)
0. After A08 implements the D14 request: verify behind a TLS proxy that two clients get separate login 429 buckets.
0b. After A08 implements D15: confirm cached catalogue calls carry `X-Internal-Caller` and no XFF (API log has no 429 for the Next server under load).
## Next (Priority 3 details)
1. `grep` `src/modules/*/*.module.ts` vs the `features` array; every module dir is currently reachable (A04 via CommerceModule, A05 via OrdersModule).
2. `cd backend && npx tsc --noEmit -p tsconfig.json` ; `npx jest --config jest.config.cjs` ; `DATABASE_URL=.../kb_a01 MEDIA_ROOT=<scratch> npx jest --config test/jest-e2e.config.cjs --runInBand`.
3. Boot: `DATABASE_URL=.../kb_a01 npx ts-node --transpile-only -r tsconfig-paths/register tools/boot-check.ts`.

## Integration results (2026-12-23 ~09:30, kb_a01, all 14 feature modules registered)
- Boot (createTestApp path and real `main.ts` listen on 4101): OK. `/health/ready` 200, OpenAPI 115 paths, products/categories/cart/shipping/payments/content 200, `/auth/me` 401. Invalid env -> exit 1 with full problem list.
- `tsc --noEmit` (tsconfig.json and tsconfig.build.json): clean. `eslint "{src,test}/**/*.ts"`: clean.
- `prettier --check`: my files clean; 78 files of other agents not formatted (catalog 12, orders 9, promotions 7, payments 6, content 6, checkout 6, shipping 4, communication 4, settings 3, cart 3, reviews 2, media 2, admin-dashboard 2, test/qa 5, orders/commerce e2e specs). `npm run format:check` therefore fails overall (owners: A04, A05, A06, A09).
- Unit (`npx jest --config jest.config.cjs`): 26 suites, 295/295 pass.
- E2E full run (`--runInBand`): 9 suites: 5 pass, 3 fail, 1 skipped (qa-rate-limit, needs QA_RATE_LIMITS=1); 135 pass, 4 fail, 8 skipped.
  - foundation (A01) 24/24, auth + users (A03) pass, a06-admin (A06) pass, db/integrity (A02/TL) pass, orders (A05) pass.
  - commerce (A04): 1 fail in full run ("merges the guest cart on login": `cotton-saree` line missing after merge); passes 15/15 when run alone -> order/data-dependent with other suites on a shared DB.
  - qa-contract (A09): 2 fail also in isolation: QA-MONEY-002 `POST /cart/items` with `items[0]` from the product list returns 400 (likely a product needing `variantId`, test assumption vs A04 contract); QA-SEC-007 `POST /orders` returns 422 (probably PRICE_CHANGED/coupon/cart state; A05/A09 to check).
  - qa-auth-matrix (A09): QA-AUTHZ-001 expects 401 but `GET /api/v1/orders/{orderNumber}` and `GET /media/{file}` return 404 without a session; both are guest/public by design (order token, public media), so the QA route list should mark them public (A09) or A05 should document it.

## Blockers
- none
