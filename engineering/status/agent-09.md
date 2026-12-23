# Agent 09 - QA Automation (status)

Updated: 2026-12-23 09:30

## Done (Phase 1)
- `playwright.config.ts`: projects chromium-desktop, chromium-mobile (Pixel 7), firefox, webkit; artifacts in `qa-reports/fullstack/artifacts/run-<ts>/` (html, results.json, traces/screenshots/videos on failure, server logs).
- `e2e/support/*`: global setup starts API 4109 (kb_a09 drop/create UTF8 + migrate deploy + seed + seed-dev, a09-only build in `backend/test/qa/.dist-a09`) and Next production build `.next-a09` on 3209, or reuses `E2E_BASE_URL`/`E2E_API_URL`; `E2E_MODE=demo` for the storefront demo. PID-recorded teardown (taskkill /T by PID only), build dirs deleted. Verified in demo mode: build, start, teardown, no leftover processes or `.next-a09`.
- Journeys `e2e/customer/{auth,catalog,cart-wishlist,checkout,forms}.spec.ts`, `e2e/a11y/axe.spec.ts`, `e2e/responsive/responsive.spec.ts` (208 test instances over 4 projects before the RESP split).
- Backend contract suite `backend/test/qa/` (`jest -c test/qa/jest-qa.config.cjs`): deny-by-default from OpenAPI, customer->admin 403, permission matrix per seeded role, error shape, request id, validation/fieldErrors/whitelist, pagination caps, money format, CSRF origin rule, cookie flags, no secrets, IDOR, rate limits (opt-in `QA_RATE_LIMITS=1`).
- Regression harness copied to `qa-reports/fullstack/regression/tests` (paths/ports rewritten to 3209/.next-a09, baseline untouched) + driver `fullstack-pipeline.cjs`.
- `engineering/DEFECTS.md` started (FS-001).

## Evidence (latest runs)
- E2E demo mode, chromium-desktop + chromium-mobile: 42 passed, 4 failed, 58 skipped (backend-only journeys skip in demo). Failures: FS-001 (real a11y defect), J-CAT-04 + RESP-01 (test-data/timeout issues in my specs, fixed since, not re-run yet).
- QA contract suite in-process on kb_a09 (QA_STAFF_PASSWORD set): 24 passed, 18 failed, 4 skipped. All failures are 404s because catalog/cart/orders/payments modules (A04/A05) are not yet registered in app.module.ts; not defects yet.
- Root Vitest + coverage: 95/95 pass; stmts 15.44%, lines 15.24% (`qa-reports/fullstack/coverage/frontend`).
- Backend Jest unit + coverage: 26 suites, 295/295 pass; stmts 31.61%, lines 31.81% (`qa-reports/fullstack/coverage/backend-unit`).
- Regression pipeline attempt 1: demo build failed (A08 WIP: `@/components/reviews/review-form` missing) -> not executed; will retry.

## In progress
- Waiting for frontend build to be green to run the regression pipeline; waiting for A04/A05 module registration.

## Next (exact)
1. `cd qa-reports/fullstack/regression/tests && node fullstack-pipeline.cjs` once `next build` succeeds (check `npx next build` errors first via a quick tsc).
2. Re-run E2E demo (`E2E_MODE=demo npx playwright test`) all 4 projects.
3. When A04/A05 are registered: `cd backend && DATABASE_URL=.../kb_a09 QA_STAFF_PASSWORD=Qa-Local-Staff-2026 npx jest -c test/qa/jest-qa.config.cjs`, then full-stack E2E (`npx playwright test`, starts its own stack), then rate limits (`QA_RATE_LIMITS=1`).
4. Backend e2e (`npm run test:e2e` on kb_a09) + coverage; Agent 06 admin specs (`e2e/admin`).
5. Compare regression results with `qa-reports/final-regression/logs/results.json` (PASS->FAIL list), write `qa-reports/fullstack/REGRESSION_COMPARISON.md`, `engineering/TEST_COVERAGE_REPORT.md`.

## Notes for others
- Staff password for the QA DB is a local test value set in `e2e/support/env.ts` (`E2E_STAFF_PASSWORD` override); seed-dev uses `SEED_STAFF_PASSWORD`.
- To watch: SSR calls from the Next server all come from one IP; with THROTTLE_GLOBAL_LIMIT=120/min/IP the API could throttle the whole storefront in production unless the client IP is forwarded/trusted (A01/A08/A10). Will verify once integration lands.

## Blockers
- None external. Dependent on A04/A05 registration and a green frontend build.
