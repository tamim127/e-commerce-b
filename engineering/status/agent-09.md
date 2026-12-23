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

## Update 2026-12-23 11:20 (resumed after usage-limit stop)
- Regression pipeline attempt 2 was interrupted at step `ui-metrics` (session stop); no orphan processes found; `.next-a09` removed. Will re-run after the full-stack E2E (both need :3209).
- QA contract suite on fresh kb_a09 (seed + seed-dev): 42 passed, 4 skipped (rate limits opt-in). Evidence `qa-reports/fullstack/regression/logs/jest-qa.json`.
- Rate limits `QA_RATE_LIMITS=1`: in-memory 4/4, Redis (REDIS_URL redis://127.0.0.1:6379/13) 4/4 x3 runs. Added beforeAll flush of Redis DB 13 only (stale counters made 004 fail on a re-run). Evidence `logs/jest-qa-rate-{memory,redis}.json`.
- a11y specs tagged `@a11y` (CI greps it).
- Running: full-stack Playwright, all 4 projects (`npx playwright test`).

## STOPPED 2026-12-23 ~11:35 (owner asked to save and stop) - exact state for resume
Processes: full-stack Playwright run stopped mid-way; its recorded API (PID 2988) and Next (PID 6632) were already gone; no leftover node/browser processes from A09. Deleted `.next-a09`, `backend/test/qa/.dist-a09`, state/run-id files. DB `kb_a09` kept (seeded); Redis DB 13 used only by the rate-limit suite.

Suites run and results (this session):
- Root Vitest + coverage: 95/95 pass (lines 15.2%). Backend unit + coverage: 295/295 (lines 31.8%). Backend e2e full run (morning): 81/86, 5 fail = FS-002. Coverage summaries: `node qa-reports/fullstack/coverage/summarize.cjs frontend backend-unit backend-e2e` (numbers are from the morning, modules still changing).
- QA contract suite (kb_a09): 42 pass, 4 skipped (rate limits opt-in). Rate limits: 4/4 in-memory, 4/4 Redis (x3).
- E2E demo mode (morning, chromium x2): 42 pass / 4 fail / 58 skipped.
- E2E full-stack attempt 1: API build failed (A05 WIP TS error in payments.service.ts, fixed since). Attempt 2 (all 4 projects): STOPPED after 16 ok / 4 failed (chromium-desktop: A11Y signed-in account pages, A11Y checkout with cart, e2e/admin "admin moves a COD order to processing" + 1 more); failures NOT yet analysed, nothing recorded as defect from them. Partial artifacts: `qa-reports/fullstack/artifacts/run-2026-12-23T05-21-52-913Z/`.

Not run: full-stack E2E in firefox/webkit/mobile; regression pipeline (attempt 2 interrupted at `ui-metrics`, 11/~70 steps; `logs/run-status.json` partial); regression comparison; final TEST_COVERAGE_REPORT numbers; FS-002 re-test.

DEFECTS.md: FS-001 (Low, A07, cart link axe 2.5.3) OPEN - code unchanged; FS-002 (Medium, A03/A01, backend e2e order dependence) OPEN - CI works around it by ordering + re-seed.

Resume steps (exact):
1. `npx playwright test` (all 4 projects); analyse failures in the run folder, file defects with evidence copied to `qa-reports/fullstack/evidence/`.
2. `cd qa-reports/fullstack/regression/tests && rm ../logs/run-status.json ../logs/fullstack-pipeline-status.json ../logs/results.json; node fullstack-pipeline.cjs` (~1 h, demo build on :3209), then `node compare-results.cjs --pw <run>/results.json --jest ../logs/jest-qa.json`.
3. Re-run backend e2e in one run for FS-002; rerun coverage; finish `engineering/TEST_COVERAGE_REPORT.md` with release recommendation.

## Update 2026-12-23 16:00 (resumed; afternoon session)
Done:
- FS-001 VERIFIED (a11y "checkout with a cart" passes on chromium-desktop, run-2026-12-23T08-58-44-648Z).
- FS-002 re-tested on fresh `kb_test_fs002`: run 1 failed (commerce did not load during A01's app.module edit, so nothing re-seeded roles and auth.e2e got `roles: []`); run 2 passed 139/139 (+2 skipped) only thanks to suite order. Still OPEN, root cause unchanged (foundation truncates roles; auth/users never re-seed).
- Coverage (afternoon): frontend Vitest 153/153, lines 18.5%; backend unit 351 pass/2 skipped, lines 48.3%; backend e2e 139 pass/2 skipped, lines 87.7% (branches 64.1%). Tables in `engineering/TEST_COVERAGE_REPORT.md`.
- Full-stack Playwright, run 1 (all 4 projects): chromium-desktop 58 ok/4 fail/1 skip, chromium-mobile 54 ok/2 fail/7 skip; firefox hung (axe helper page), run stopped by me (its API/Next had already exited).
  - Test fixes (A09 files): `e2e/support/fixtures.ts` axe legacy mode (default mode opens a blank helper page that hangs in Firefox and at cold start); `cart-wishlist.spec.ts` J-WISH-01 settles before the remove click; `auth.spec.ts` J-AUTH-01 checks SameSite on the Set-Cookie header (WebKit for Windows reports None for every cookie); `checkout.spec.ts` J-PAY-01/02 `test.fixme` on webkit (FS-005).
  - Shared edit: `e2e/admin/admin.spec.ts` openNavIfCollapsed retries the menu click until the nav shows (logged in SHARED_EDITS.md; A06 to review).
- Run 2 (firefox + webkit, after the axe fix): firefox 55 ok/0 fail/8 skip; webkit 52 ok/3 fail/8 skip (all 3 analysed: SameSite test issue + FS-005 x2).
- Defects filed: FS-003 Medium A01 (proxy ECONNRESET -> 500), FS-004 Low A08 (wishlist removal race), FS-005 Low A05/A01 (WebKit sandbox CSP upgrade).
- `engineering/RELEASE_RECOMMENDATION.md`: NO-GO for production, GO for staging.
- Regression pipeline: write-retry shim `qa-reports/fullstack/regression/tests/fs-retry.cjs` (a transient Windows `UNKNOWN` open error killed attempt 3); attempt 4 running.

## FINAL 2026-12-23 16:55 (A09 done for this pass)
- Regression pipeline attempt 4 completed (all steps). Comparison: `qa-reports/fullstack/REGRESSION_COMPARISON.md` with an A09 analysis of the 58 PASS->FAIL rows (32 stale static findings, 5 soft-404 rows not reproducible, 17 guest-account SEO rows -> FS-006, 3 desktop journey rows -> FS-007, 1 = baseline BUG-064).
- A07 request: stale `bajarplus-orders` key fixed in `qa-reports/tests/xbrowser.cjs` (baseline copy); the fullstack copy already used `kroybela-orders`; xbrowser journey passes on Chrome + Edge in the pipeline.
- Final Playwright run (all 4 projects, `run-2026-12-23T10-33-47-402Z`): 223 pass / 3 fail / 26 skip. chromium-desktop 62/0/1, chromium-mobile 54/2/7, firefox 54/1/8, webkit 53/0/10. No `Failed to proxy` in this run.
  - 2 failures = new FS-008 (Medium, A08: cart line duplicated/lost when navigating during add-to-cart; start-up syncs not serialized). Test helper `addCurrentProductToCart` now waits for the POST.
  - 1 = admin mobile menu helper returned before the shell rendered; fixed (second shared edit to `e2e/admin/admin.spec.ts`, same SHARED_EDITS line).
  - Re-check of the 5 changed tests on 4 projects: 20/20 (`run-2026-12-23T10-39-59-235Z`).
- Defects open from A09 today: FS-002 (M), FS-003 (M), FS-004 (L), FS-005 (L), FS-006 (L), FS-007 (L), FS-008 (M). FS-001 VERIFIED.
- Reports: `engineering/TEST_COVERAGE_REPORT.md` (coverage + results), `engineering/RELEASE_RECOMMENDATION.md` (NO-GO production / GO staging).
- Cleanup: no A09 servers running; `.next-a09` and `.dist-a09` removed by teardown; `kb_test_fs002` dropped; `kb_a09` kept.
Left: re-test FS-002/003/004/005/006/007/008 when owners fix them; remove the webkit `fixme` on J-PAY-01/02 after FS-005; full-stack run twice green on the release commit; SSLCommerz live sandbox (owner credentials).

## Re-test pass 2026-12-23 17:00-17:45 (TL request)
- Full Playwright, 4 projects, own stack (`run-2026-12-23T10-54-54-026Z`, 256 tests): 231 pass, 1 fail, 24 skip. chromium-desktop 63/0/1, chromium-mobile 57/0/7, firefox 56/0/8, webkit 55/1/8. The only failure, J-CAT-04 on webkit, is a flake: 20/20 on a 5x repeat on all projects (watch item). No `Failed to proxy` in web.log.
- Removed the webkit `fixme` on J-PAY-01/02: they pass on all 4 projects. Reviewed A06's new admin reconcile test: sound, passes on all 4. A08's success-page headings are not asserted by the e2e specs (J-PAY-03 checks only the API status), so no change was needed.
- New `e2e/customer/regressions.spec.ts` (FS-004/006/007/008, reproduces the original timing) and `backend/test/qa/order-sequencer.cjs` (fixed suite order, E2E_ORDER=alpha|reverse).
- Backend e2e in two orders: 145 pass / 2 skipped each.
- Defects: VERIFIED FS-002, FS-003, FS-004, FS-005, FS-006, FS-007. REOPENED FS-008 (lost-line variant 1/24 on Firefox; duplicate fixed). FS-101 left to the TL/A11 verification.
- RELEASE_RECOMMENDATION.md updated: NO-GO for production (narrowly: FS-008 residual, IPN signature re-check, production TLS/Redis/backups); GO for staging/demo.
- Cleanup: no A09 servers left (teardown); kb_test_fs002 dropped; kb_a09 kept. Did not touch kroybela-live.
