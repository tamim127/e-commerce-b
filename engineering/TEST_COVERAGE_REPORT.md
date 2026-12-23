# Test coverage report (Agent 09, independent verifier)

Status: 2026-12-23 afternoon run (Agent 09 final). Release recommendation: `engineering/RELEASE_RECOMMENDATION.md`. Every number below comes from a tool run recorded under "Evidence"; nothing is estimated.

## Suites and how to run them

| Suite | Location | Command | Notes |
|---|---|---|---|
| Frontend unit/component (Vitest) | `tests/**`, `src/**/*.test.ts(x)` | `npx vitest run --coverage` | 95 original tests preserved (153 now) |
| Backend unit (Jest) | `backend/src/**/*.spec.ts` | `cd backend && npm run test:cov` | |
| Backend e2e (Jest + supertest, real Postgres) | `backend/test/*.e2e-spec.ts` | `cd backend && DATABASE_URL=.../kb_test_x npm run test:e2e` | needs migrate deploy + reference seed |
| API contract (A09, black box) | `backend/test/qa/*.e2e-spec.ts` | `cd backend && DATABASE_URL=.../kb_a09 QA_STAFF_PASSWORD=... npx jest -c test/qa/jest-qa.config.cjs` (or `QA_API_URL=http://localhost:4109`) | needs seed + seed-dev; rate limits opt-in `QA_RATE_LIMITS=1` |
| Browser E2E (Playwright) | `e2e/**` (A09), `e2e/admin/**` (A06) | `npx playwright test` (starts API 4109 + Next 3209) / `E2E_BASE_URL=... npx playwright test` / `E2E_MODE=demo npx playwright test` | projects: chromium-desktop, chromium-mobile (Pixel 7), firefox, webkit |
| Original regression matrix (2,781 instances) | `qa-reports/fullstack/regression/tests` | `node fullstack-pipeline.cjs` then `node compare-results.cjs` | demo mode, baseline untouched |

## Coverage (2026-12-23, afternoon run)

Regenerate the tables with `node qa-reports/fullstack/coverage/summarize.cjs frontend backend-unit backend-e2e` (run inside `qa-reports/fullstack/coverage`). Critical-module groups are path-based (see `GROUPS` in that script).

### Frontend, Vitest + @vitest/coverage-v8: 20 files, 153/153 pass

`npx vitest run --coverage --coverage.reportsDirectory=qa-reports/fullstack/coverage/frontend`

| Scope | Lines | Statements | Branches | Functions |
|---|---|---|---|---|
| overall | 18.5% (827/4471) | 18.4% (1001/5426) | 17.4% (875/5042) | 15.7% (309/1973) |
| auth (1 file) | 45.4% (44/97) | 40.8% (49/120) | 14.3% (10/70) | 21.3% (10/47) |
| pricing/cart (2 files) | 75.9% (82/108) | 75.0% (108/144) | 67.1% (55/82) | 75.5% (40/53) |
| coupons (1 file) | 100% (14/14) | 100% (18/18) | 93.8% (15/16) | 100% (3/3) |
| orders (2 files) | 50.0% (21/42) | 52.9% (27/51) | 69.4% (25/36) | 35.7% (5/14) |

Low overall frontend unit coverage is expected: pages and most components are covered by the browser suite (Playwright), not by Vitest. A first attempt under heavy load had 1 timeout and 3 worker-start errors; the clean re-run above is the number of record.

### Backend unit, Jest: 33 suites, 351 pass, 2 skipped

`cd backend && npx jest -c jest.config.cjs --coverage`

| Scope | Lines | Statements | Branches | Functions |
|---|---|---|---|---|
| overall | 48.3% (2425/5025) | 48.1% (2887/6001) | 40.3% (1925/4778) | 29.1% (387/1328) |
| auth (23 files) | 55.2% (428/775) | 53.6% (504/941) | 59.5% (412/693) | 35.0% (78/223) |
| pricing/cart (3 files) | 25.0% (60/240) | 26.8% (74/276) | 21.9% (49/224) | 14.8% (8/54) |
| coupons (7 files) | 33.2% (113/340) | 33.8% (141/417) | 31.1% (132/424) | 10.6% (10/94) |
| inventory (2 files) | 14.5% (16/110) | 15.3% (20/131) | 16.3% (21/129) | 0.0% (0/30) |
| orders (22 files) | 46.0% (366/795) | 45.9% (436/949) | 32.4% (260/802) | 23.1% (49/212) |
| payments (9 files) | 52.6% (297/565) | 52.6% (346/658) | 40.2% (245/610) | 45.3% (48/106) |

### Backend e2e, Jest + supertest on real Postgres: 8 suites, 139 pass, 2 skipped

Fresh DB `kb_test_fs002`, all suites in one run (`--runInBand`, Redis suites excluded: they use Redis DB 14/15 owned by A03/A01; sslcommerz-live skipped without credentials). Passes only in a favourable suite order, see FS-002.

| Scope | Lines | Statements | Branches | Functions |
|---|---|---|---|---|
| overall | 87.7% (5162/5886) | 84.1% (5833/6939) | 64.1% (3124/4870) | 81.4% (1131/1389) |
| auth (27 files) | 88.2% (771/874) | 85.6% (890/1040) | 65.3% (462/707) | 87.1% (196/225) |
| pricing/cart (5 files) | 82.4% (211/256) | 78.9% (232/294) | 71.4% (160/224) | 75.9% (41/54) |
| coupons (9 files) | 73.5% (299/407) | 69.9% (346/495) | 52.1% (222/426) | 66.7% (72/108) |
| inventory (4 files) | 96.5% (136/141) | 89.6% (147/164) | 75.2% (97/129) | 81.3% (26/32) |
| orders (29 files) | 90.9% (871/958) | 85.8% (963/1123) | 66.8% (556/832) | 83.0% (190/229) |
| payments (10 files) | 89.2% (511/573) | 84.5% (567/671) | 62.8% (383/610) | 83.2% (89/107) |

Weakest critical area: coupons (52% branches in e2e, 31% in unit). Branch coverage overall (64%) is the main gap; error and edge branches in promotions and payments deserve targeted unit tests.

## Results

All runs 2026-12-23 (afternoon), full-stack = API 4109 (DB kb_a09, seed + seed-dev) + production storefront 3209.

| Suite | Result | Evidence |
|---|---|---|
| Frontend Vitest | 153/153 pass (20 files) | `qa-reports/fullstack/coverage/frontend` |
| Backend unit (Jest) | 351 pass, 2 skipped (33 suites) | `qa-reports/fullstack/coverage/backend-unit` |
| Backend e2e, all suites in one run | Run 1: 2 suites failed (FS-002 + mid-edit app.module); run 2: 139 pass, 2 skipped | `qa-reports/fullstack/evidence/FS-002/` |
| API contract suite (A09) | 42 pass, 4 skipped (morning; rate limits 4/4 memory, 4/4 Redis DB 13) | `qa-reports/fullstack/regression/logs/jest-qa*.json` |
| Playwright full-stack, final run (252 tests) | **223 pass, 3 fail, 26 skipped** | `qa-reports/fullstack/artifacts/run-2026-12-23T10-33-47-402Z/` |
| - chromium-desktop | 62 pass, 0 fail, 1 skip | |
| - chromium-mobile | 54 pass, 2 fail, 7 skip | J-CART-01 (FS-008), admin support-user menu (test timing, fixed) |
| - firefox | 54 pass, 1 fail, 8 skip | A11Y checkout with a cart (FS-008) |
| - webkit | 53 pass, 0 fail, 10 skip | incl. J-PAY-01/02 `fixme` (FS-005) |
| Re-check of the fixed tests (5 tests x 4 projects) | 20/20 pass | `qa-reports/fullstack/artifacts/run-2026-12-23T10-39-59-235Z/list-output.log` |
| Original regression matrix (demo build) | 2,362 of 2,781 executed: 2,071 PASS, 127 FAIL, 60 BLOCKED; 58 PASS->FAIL analysed: 2 real Low defects (FS-006, FS-007), rest stale static findings or not reproducible | `qa-reports/fullstack/REGRESSION_COMPARISON.md` |

Skips (all with a reason): the RESP-01 viewport sweep (7 widths) runs once, on chromium-desktop; RESP-02 runs on the mobile project only; J-PAY-01/02 are `fixme` on webkit (FS-005).

Earlier runs of the day: run `run-2026-12-23T08-58-44-648Z` (chromium x2: 112 ok, 6 fail) and `run-2026-12-23T09-18-40-608Z` (firefox 55/0, webkit 52/3). Failures were classified as test issues (axe helper-page hang at cold start and in Firefox, J-WISH-01 click before session known, SameSite read from WebKit's cookie jar, admin mobile menu click before hydration) and fixed in the tests, or filed: FS-003, FS-004, FS-005.

Defects filed today: FS-003 (Medium, A01), FS-004 (Low, A08), FS-005 (Low, A05/A01), FS-006 (Low, A08), FS-007 (Low, A07), FS-008 (Medium, A08). FS-001 VERIFIED. FS-002 still OPEN.

## Not testable here

- Real devices (iPhone Safari, Android Chrome): only Playwright engines and device emulation.
- Real payment gateways (Stripe, SSLCommerz, bKash, Nagad): no merchant credentials; only COD and the dev-only sandbox provider.
- Real email delivery: outbox transport only (tokens read from the EmailOutbox table).
- Screen readers (NVDA, JAWS, VoiceOver, TalkBack): only automated axe-core checks.
- Production infrastructure (TLS, CDN, proxy IP forwarding, backups): not deployed.
