# COMPLETE REGRESSION REPORT

Date: 2026-12-22. Evidence: `qa-reports/final-regression/` (scripts, logs, screenshots, `results.json`, `TEST_RESULTS.md`). The baseline (`qa-reports/logs/results.json`, all original reports) is untouched.

## What was run

The full original protocol was re-executed from scratch against a fresh production build: the same 787 checklist items (FRONTEND_PRODUCTION_QA.md), the same collector scripts (crawl, UI metrics, responsive sweep at 19 viewports and 15 breakpoint edges, navigation, functional, forms, API modes, state, edge, accessibility with axe, SEO, security, performance with Lighthouse, five browser engines, journeys) and the same phase assertion scripts, into a new result store. Then:

1. A **re-evaluation overlay** (`phase26-reeval.cjs`): many baseline instances were recorded by the first audit as hard-coded FAIL strings in the phase scripts (for example "UI-021-FOOTER-TABBAR … FAIL BUG-002"). Re-running the script cannot change those, so each such instance was re-measured by a purpose-written check and re-recorded **under its original ID** with the measured evidence. 221 instances were re-evaluated this way (40 unchanged status, 181 changed).
2. **Fixtures** for the previously BLOCKED data tests: local mock feed + isolated dev servers (300-char title, 5,000-char description, missing/unreachable images, empty/single/1,000-product catalogues, malformed records, zero price, out-of-stock, HTTP 500, garbage JSON, 12 s/30 s/never-answering feeds, variants via the demo fallback, price and stock changes between sessions).
3. **Production-mode and site-URL builds** (separate builds) for the demo-vs-production behaviour and environment-driven URLs; an error-boundary run with a failing API that heals; a scroll-restoration matrix; controlled cold starts; static checks (import graph, dependencies, catch blocks).

## Totals

|  | Baseline | Final |
|---|---|---|
| Test instances | 2780 | 2781 |
| PASS | 2081 | 2390 |
| FAIL | 367 | 80 |
| BLOCKED | 127 | 122 |
| NOT_TESTED | 32 | 16 |
| N/A | 173 | 173 |

- FAIL -> PASS: **281**. PASS -> FAIL: **0**.
- Instances only in the baseline: none. Instances only in the final run: SEO-030-PLACEHOLDER.
- The 7 N/A groups (no file inputs, single language, and so on) are unchanged.

By phase (pass/fail/blocked/not-tested/N/A):

| Phase | Baseline pass/fail/blocked/not-tested/N/A | Final pass/fail/blocked/not-tested/N/A |
|---|---|---|
| 00 PROJECT DISCOVERY | 22/0/1/0/2 | 22/0/1/0/2 |
| 01 APPLICATION HEALTH | 16/1/0/0/3 | 16/1/0/0/3 |
| 02 UI AND VISUAL DESIGN | 326/10/2/1/0 | 336/0/2/1/0 |
| 03 RESPONSIVE DESIGN | 679/14/3/0/3 | 693/0/3/0/3 |
| 04 NAVIGATION AND ROUTING | 179/11/0/0/1 | 190/0/0/0/1 |
| 05 INTERACTIVE FUNCTIONALITY | 71/10/0/0/15 | 81/0/0/0/15 |
| 06 FORMS AND VALIDATION | 132/51/20/11/37 | 155/39/20/0/37 |
| 07 LOADING, EMPTY AND ERROR STATES | 24/16/1/2/1 | 43/0/0/0/1 |
| 08 API AND BACKEND INTEGRATION | 27/5/3/1/3 | 30/2/3/1/3 |
| 09 REAL-WORLD EDGE CASES | 29/9/7/1/4 | 44/1/1/0/4 |
| 10 PERFORMANCE OPTIMIZATION | 76/16/0/1/0 | 81/11/0/1/0 |
| 11 CROSS-BROWSER COMPATIBILITY | 68/0/60/10/12 | 68/0/60/10/12 |
| 12 ACCESSIBILITY | 152/109/1/0/1 | 260/1/1/0/1 |
| 13 TECHNICAL SEO | 106/51/2/0/2 | 155/0/4/1/2 |
| 14 SECURITY AND PRIVACY REVIEW | 15/5/3/0/4 | 18/2/3/0/4 |
| 15 REACT, NEXT.JS AND TYPESCRIPT | 33/7/0/0/0 | 39/1/0/0/0 |
| 16 AI-GENERATED CODE AUDIT | 11/24/0/1/0 | 27/8/0/1/0 |
| 17 WIX HEADLESS AND CMS | 0/0/0/0/35 | 0/0/0/0/35 |
| 18 MULTILINGUAL TESTING | 16/4/1/0/9 | 18/2/1/0/9 |
| 19 E-COMMERCE, BOOKING AND PAYMENT | 17/2/8/2/11 | 21/2/6/0/11 |
| 20 BROWSER DEVELOPER TOOLS | 22/1/0/0/0 | 23/0/0/0/0 |
| 21 AUTOMATED TESTING | 14/3/0/1/2 | 17/0/0/1/2 |
| 22 PRODUCT ENGINEERING AND USER EXPERIENCE | 33/9/4/0/17 | 35/9/2/0/17 |
| 23 PRODUCTION DEPLOYMENT READINESS | 3/9/11/0/2 | 7/1/15/0/2 |
| 25 REGRESSION TESTING | 10/0/0/1/9 | 11/0/0/0/9 |

## Test changes (added / changed / removed) and why

| Script | Change | Reason |
|---|---|---|
| forms.cjs | pw-min value now contains a digit | password policy was tightened (min 8 with a digit and a non-digit) as part of the earlier phone/password fixes |
| forms.cjs | scrolls to the bottom and waits for #newsletter-email on the home form | the newsletter form now mounts when it nears the viewport (code-splitting) |
| forms-e.cjs | re-opens checkout with a cart and refills customer fields between phone variants | +880 and Bengali-digit numbers are now accepted, so the first variant places an order |
| edge-a/b/c, journey, seo30 | `main` -> `main:visible`, strict locators filtered to visible | Next.js keeps previous routes mounted but hidden; selectors must target the visible one |
| all scripts | `bajarplus-*` storage keys -> `kroybela-*` | persisted-state keys renamed (with migration) |
| scripts that spawn servers | project root `../..` -> `../../..` | the copies live one folder deeper in final-regression/ |
| lib.cjs | checklist path | same reason |
| phase07.cjs | STATE-023 emits PASS instead of disappearing when the status is no longer 500 | keeps the original instance IDs (the bug is fixed) |
| fixtures*.cjs (new) | isolated dev servers + local mock feed (DEMO_FEED_URL, NEXT_DIST_DIR) | executes the previously BLOCKED data-edge tests |
| reeval*.cjs, checkout-fields.cjs, codecheck.cjs, phase26-reeval.cjs (new) | measure and re-assign instances whose baseline status was hard-coded from first-audit analysis | see below |

Instance IDs added: SEO-030-PLACEHOLDER. Removed: none. No test was disabled and no assertion was weakened; statuses only moved when a measurement now supports them.

## Unavailable in this environment (recorded honestly, not skipped silently)

| Instances | Reason |
|---|---|
| 15 × BROWSER-004-CSS-RENDERING, BROWSER-004-FONT-RENDERING, BROWSER-004-RESPONSIVE-LAYOUTS, … | BLOCKED: Safari Desktop: needs macOS; not available. Playwright WebKit (BROWSER-010) is n |
| 15 × BROWSER-005-CSS-RENDERING, BROWSER-005-FONT-RENDERING, BROWSER-005-RESPONSIVE-LAYOUTS, … | BLOCKED: Chrome Android: no physical Android device/emulator in this environment. |
| 15 × BROWSER-006-CSS-RENDERING, BROWSER-006-FONT-RENDERING, BROWSER-006-RESPONSIVE-LAYOUTS, … | BLOCKED: Safari iOS: no physical iPhone or iOS simulator available. |
| 15 × BROWSER-007-CSS-RENDERING, BROWSER-007-FONT-RENDERING, BROWSER-007-RESPONSIVE-LAYOUTS, … | BLOCKED: Samsung Internet: not installed; no device. |
| 6 × FORM-029-LOGIN, FORM-029-REGISTER, FORM-029-FORGOT, … | BLOCKED: No server exists; validation is client-only (zod in the browser) and bypassable. |
| 6 × BROWSER-001-BROWSER-AUTOFILL, BROWSER-002-BROWSER-AUTOFILL, BROWSER-003-BROWSER-AUTOFILL, … | NOT_TESTED: Real browser autofill cannot be triggered from automation (autocomplete tokens v |
| 6 × SHOP-022-NO-PAYMENT, SHOP-023-NO-PAYMENT, SHOP-024-NO-PAYMENT, … | BLOCKED: No payment gateway, sandbox, email service or backend exists. Cash on delivery i |
| 5 × FORM-032-LOGIN, FORM-032-REGISTER, FORM-032-FORGOT, … | BLOCKED: No CRM integration exists |
| 5 × FORM-033-LOGIN, FORM-033-REGISTER, FORM-033-FORGOT, … | BLOCKED: No email service exists |
| 3 × API-020-SANDBOX, API-022-SANDBOX, API-023-SANDBOX | BLOCKED: No writable backend or sandbox exists |
| 2 × FORM-032-CHECKOUT, FORM-033-CHECKOUT | BLOCKED: No order backend/email service |
| 2 × BROWSER-003-FIXED-POSITIONING, BROWSER-009-FIXED-POSITIONING | NOT_TESTED: Mobile-only fixed bars were not exercised in Firefox (no mobile emulation; width |
| 2 × BROWSER-003-TOUCH-INTERACTIONS, BROWSER-009-TOUCH-INTERACTIONS | NOT_TESTED: Firefox desktop has no touch emulation in Playwright |
| 2 × SEO-012-URLS, SEO-028-DOMAIN | BLOCKED: mechanism verified with a test host (209 URLs, all on it); the real production d |
| 2 × JOURNEY-015-DESKTOP, JOURNEY-015-MOBILE | BLOCKED: Order submits as cash-on-delivery to a local store; no sandbox payment integrati |
| 2 × DEPLOY-002-CONFIG, DEPLOY-020-REQUIREMENTS | BLOCKED: site URL, contact details, legal copy and API base must be supplied by the owner |
| 2 × DEPLOY-017-BLOCKED, DEPLOY-018-BLOCKED | BLOCKED: Production not available |
| 1 × DISC-022-PROJECT | BLOCKED: No approved design file (no Figma/images in repo). Design was iterated in chat;  |
| 1 × UI-001-ALL | BLOCKED: No approved design file exists in the repo; design was iterated in chat. Objecti |
| 1 × UI-029-ALL | NOT_TESTED: No disabled button present in default page states; disabled styling (opacity) is |
| 1 × UI-032-ALL | BLOCKED: Cannot be verified by automation; needs a native Bengali reviewer (product names |
| 1 × RESP-026-ALL | BLOCKED: A virtual keyboard cannot be produced by desktop browser emulation. |
| 1 × RESP-028-ALL | BLOCKED: CSS uses env(safe-area-inset-bottom) and viewport-fit=cover, but non-zero insets |
| 1 × RESP-035-ALL | BLOCKED: No physical device available in this environment; all mobile results are emulati |
| 1 × FORM-029-COUPON | BLOCKED: No server; client-only validation |
| 1 × FORM-029-CHECKOUT | BLOCKED: No server |
| 1 × API-026-VERSION | NOT_TESTED: DummyJSON is unversioned; no schema validation (zod) on the feed |
| 1 × EDGE-025-ALL | BLOCKED: Requires two deployments; not available locally |
| 1 × PERF-020-RERENDER | NOT_TESTED: Requires React Profiler tooling not available in this harness |
| 1 × SEO-030-PLACEHOLDER | NOT_TESTED: run in phase13b |
| 1 × A11Y-012-SR | BLOCKED: No screen reader available in this environment. Accessible names/roles verified  |
| 1 × SEO-015-ALL | BLOCKED: No staging environment/config to evaluate; robots.txt is identical for every env |
| 1 × SEO-029-ALL | BLOCKED: No access/credentials; site not deployed |
| 1 × SEC-006-ALL | BLOCKED: Only http://localhost tested; no deployment |
| 1 × SEC-012-SERVER-AUTHZ | BLOCKED: No backend exists to review |
| 1 × SEC-024-BOUNDARY | BLOCKED: No backend; all rules (coupons, prices, order ownership) enforced only in the br |
| 1 × AI-026-ALL | NOT_TESTED: Repository has 2 commits; cannot diff test history meaningfully; 59 tests with a |
| 1 × LANG-030-QUALITY | BLOCKED: Requires a native Bengali reviewer; many strings and all product names/descripti |
| 1 × AUTO-013-VISUAL | NOT_TESTED: Screenshots were captured and reviewed manually; no reviewed baseline or pixel-d |
| 1 × DEPLOY-005-BLOCKED | BLOCKED: No production domain exists yet |
| 1 × DEPLOY-006-BLOCKED | BLOCKED: No deployment, so no certificate to verify |
| 1 × DEPLOY-007-BLOCKED | BLOCKED: No deployment |
| 1 × DEPLOY-008-BLOCKED | BLOCKED: No domain configured |
| 1 × DEPLOY-014-BLOCKED | BLOCKED: No CDN configured or deployed |
| 1 × DEPLOY-015-BLOCKED | BLOCKED: No previous deployment exists |
| 1 × DEPLOY-019-BLOCKED | BLOCKED: Production and a physical phone are not available |
| 1 × DEPLOY-022-BLOCKED | BLOCKED: No deployment; robots.txt currently allows all environments identically |
| 1 × DEPLOY-010-PAYMENT-ENV | BLOCKED: No payment provider is configured, so there is no environment to verify |
| 1 × DEPLOY-012-MONITORING | BLOCKED: frontend reporting hook exists (src/lib/monitoring.ts, NEXT_PUBLIC_ERROR_REPORT_ |
| 1 × DEPLOY-023-ALERTS | BLOCKED: alerting needs a hosting/monitoring provider that does not exist yet |

Real Android/iOS/Samsung/Safari devices, a screen reader, a native Bengali reviewer, a deployment/CDN/domain/TLS, a payment sandbox and any backend are not available. Playwright WebKit is not Safari.

## Remaining FAIL instances

See REMAINING_BUGS.md (grouped by cited bug). The bulk (48) are BUG-009: flows that are simulated in demo mode and fail honestly in production mode.

## Observations that are not bugs but matter

- **WebKit hydration time.** In Playwright's WebKit on this Windows machine (software rendering) the page becomes interactive about 1.6 s (simple pages) to 3 s (listings) after the load event; Chromium needs 0.15–0.35 s. Controls (sort, wishlist, mega menu, lightbox) all work once hydrated in every engine, and the fixed-delay cross-browser steps were changed to wait for hydration. Backdrop-filter paint cost and the image error check were tested and ruled out. Real Safari on an iPhone must be tested before launch.
- **Code-split dialogs.** The menu, filter drawer and image lightbox load on first hover/focus/tap, so the first open can lag by one chunk load (tens to a few hundred milliseconds).
- **Lighthouse variance.** Repeated 5-run sessions of the same build gave mobile home medians of 86–93, so a single session cannot show whether a target is met; see PERFORMANCE_OPTIMIZATION_REPORT.md.

## Reproduce

`cd qa-reports/final-regression/tests && node final-pipeline.cjs` (needs the production build on :3100; steps listed in the file). Individual stages: `node run-all.cjs`, `node fixtures.cjs`, `node reeval.cjs`, `node phase26-reeval.cjs`.
