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

## In progress
- nothing

## Next (for whoever resumes Priority 3)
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
