# Test coverage report (Agent 09, independent verifier)

Status: DRAFT, updated as modules land. Every number below comes from a tool run recorded under "Evidence"; nothing is estimated.

## Suites and how to run them

| Suite | Location | Command | Notes |
|---|---|---|---|
| Frontend unit/component (Vitest) | `tests/**`, `src/**/*.test.ts(x)` | `npx vitest run --coverage` | 95 original tests preserved |
| Backend unit (Jest) | `backend/src/**/*.spec.ts` | `cd backend && npm run test:cov` | |
| Backend e2e (Jest + supertest, real Postgres) | `backend/test/*.e2e-spec.ts` | `cd backend && DATABASE_URL=.../kb_test_x npm run test:e2e` | needs migrate deploy + reference seed |
| API contract (A09, black box) | `backend/test/qa/*.e2e-spec.ts` | `cd backend && DATABASE_URL=.../kb_a09 QA_STAFF_PASSWORD=... npx jest -c test/qa/jest-qa.config.cjs` (or `QA_API_URL=http://localhost:4109`) | needs seed + seed-dev; rate limits opt-in `QA_RATE_LIMITS=1` |
| Browser E2E (Playwright) | `e2e/**` (A09), `e2e/admin/**` (A06) | `npx playwright test` (starts API 4109 + Next 3209) / `E2E_BASE_URL=... npx playwright test` / `E2E_MODE=demo npx playwright test` | projects: chromium-desktop, chromium-mobile (Pixel 7), firefox, webkit |
| Original regression matrix (2,781 instances) | `qa-reports/fullstack/regression/tests` | `node fullstack-pipeline.cjs` then `node compare-results.cjs` | demo mode, baseline untouched |

## Coverage (latest)

See the sections below; regenerated with `node qa-reports/fullstack/coverage/summarize.cjs <dirs>`.

## Results

(filled in at the end of the run)

## Not testable here

- Real devices (iPhone Safari, Android Chrome): only Playwright engines and device emulation.
- Real payment gateways (Stripe, SSLCommerz, bKash, Nagad): no merchant credentials; only COD and the dev-only sandbox provider.
- Real email delivery: outbox transport only (tokens read from the EmailOutbox table).
- Screen readers (NVDA, JAWS, VoiceOver, TalkBack): only automated axe-core checks.
- Production infrastructure (TLS, CDN, proxy IP forwarding, backups): not deployed.
