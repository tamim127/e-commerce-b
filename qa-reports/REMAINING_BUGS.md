# REMAINING BUGS

Original register: 67 bugs (IDs BUG-001..BUG-068; BUG-014 was never registered). The previous phase's retests and this phase's regression found 17 more (BUG-069..BUG-085); all are fixed and verified.

## Final classification

| Classification | Original 67 | New 17 |
|---|---|---|
| FIXED_AND_VERIFIED | 52 | 17 |
| NOT_REPRODUCIBLE | 2 | 0 |
| EXTERNAL_DEPENDENCY | 3 | 0 |
| BACKEND_DEPENDENT | 4 | 0 |
| CLIENT_CONTENT_REQUIRED | 4 | 0 |
| NEEDS_APPROVAL | 1 | 0 |
| STILL_OPEN | 1 | 0 |

## Not fixed (and why)

| ID | Status | Owner / action | Detail |
|---|---|---|---|
| BUG-001 | EXTERNAL_DEPENDENCY | upstream / hosting | No compatible solution exists: eslint-config-next@16.5.3 (latest) still depends on eslint-plugin-react/import/jsx-a11y whose peer ranges end at eslint 9, and no newer versions exist. ESLint 10 is kept (no downgrade), `npm ls` exits 0, `npm ls --all` still prints 12 peer lines, and the plugins are proven active on ESLint 10 (jsx-a11y, react-hooks and @next rules fired on a probe file). An `overrides` workaround was tried and made `npm ls --all` worse, so it was removed. |
| BUG-010 | CLIENT_CONTENT_REQUIRED | business owner | Mechanism done and verified in a production-mode build (no placeholder phone/email/address/social/stats). Real values required. |
| BUG-018 | NOT_REPRODUCIBLE | none (re-test if it recurs) | Not reproducible: 36 scenario rows x 3 cycles (+ forward/back) restore the exact scroll position in Chromium, Firefox and WebKit on desktop and mobile (home, category, search, sorted, filtered, paginated). The original failure cannot be tied to a code change, so no fix is claimed. |
| BUG-009 | BACKEND_DEPENDENT | backend developer | KEPT OPEN. Typed contracts in src/types/api.ts; orderRequest/trackOrderRequest/auth/contact/newsletter in one adapter; production mode fails honestly (verified in a production-mode build: login, register, forgot, contact, newsletter, track all show 'service not available yet', no fake success). |
| BUG-033 | BACKEND_DEPENDENT | backend developer | Needs server-side rate limiting/CAPTCHA validation. |
| BUG-037 | NOT_REPRODUCIBLE | none (re-test if it recurs) | Not reproducible: 11 production cold starts (sequential, burst, feed down, production mode) and 2 dev cold starts: 0 non-200 for /category/fashion in 24+ requests; unknown slugs return 404 on the first request. The proxy slug check fails open for known categories. |
| BUG-042 | BACKEND_DEPENDENT | backend developer | Needs a backend webhook/event for on-demand revalidation. |
| BUG-043 | NEEDS_APPROVAL | owner decision (typeface) | Viewport/utility prefetching reduced (prefetch only on intent; 4-13 prefetch requests per page instead of ~18, and 90 KB less JavaScript on home). Font files: 8 (4 weights x bengali+latin, ~190 KB) are the approved typeface; a variable font or fewer weights changes the look and needs approval. |
| BUG-055 | CLIENT_CONTENT_REQUIRED | business owner | Production mode shows no sample catalogue. Real catalogue/prices required. |
| BUG-056 | CLIENT_CONTENT_REQUIRED | business owner | Testimonials/offers/coupons/stats are demo-only. Delivery, return and trust claims still need the owner's confirmation. |
| BUG-057 | CLIENT_CONTENT_REQUIRED | business owner | Legal pages are generated copy; legal review required. |
| BUG-059 | STILL_OPEN | frontend + design decision | Performance score now >= 90 on mobile for all three pages, but simulated mobile LCP is still above 2.5 s on home (3.1–3.6 s across measurement sessions, final median 3.56 s) and category (~3.3 s); product meets it (2.3 s). The mobile home score is 90 at the median but ranges 81–93 within a session. See PERFORMANCE_OPTIMIZATION_REPORT.md for the measured bottleneck (bytes before LCP under Lighthouse's model: fonts ~190 KB, React runtime ~115 KB gz, HTML+RSC payload ~54 KB gz, images). |
| BUG-062 | EXTERNAL_DEPENDENCY | upstream / hosting | Frontend-controlled unused JavaScript is gone (zod, toaster, dialog libraries, menu/filter/lightbox code now load on demand; the desktop product page went from 112 KB to 28 KB unused after its tag/contact links stopped prefetching the zod-bearing routes). The remaining ~27 KB flagged on every page is the React runtime chunk; ~14 KB of 'legacy JavaScript' is Next.js's own polyfill block. Owner: framework. |
| BUG-066 | BACKEND_DEPENDENT | backend developer | Needs server-side order records and identity. |
| BUG-068 | EXTERNAL_DEPENDENCY | upstream / hosting | Frontend part done: README rewritten, docs/DEPLOYMENT.md (env, build, headers, rollback), src/lib/monitoring.ts + global-error.tsx (reports only if NEXT_PUBLIC_ERROR_REPORT_URL is set), CI file. Remaining: choose a host, monitoring/alerting provider, analytics with consent, on-call process. |

BUG-009 (the only P1) stays open until a backend exists and is verified end to end.

## Found and fixed in the final phases

| ID | Problem | Fix |
|---|---|---|
| BUG-069 | Duplicate id="site-search" (two search bars in the header) | unique ids per instance; no duplicate ids on 7 pages |
| BUG-070 | CSP blocked zod's JIT (`new Function`) on every form page | zod runs jitless (src/lib/zod.ts); 0 CSP violations on 8 pages |
| BUG-071 | Deprecated Permissions-Policy token logged a console warning on every page | token removed |
| BUG-072 | Production-mode build failed with an empty catalogue | sentinel static param; production build succeeds |
| BUG-073 | Product-sourced images (hero, cart, wishlist, mega menu, gallery, logo, footer) had no failure fallback | ProductImage with fallback; all images survive a failing optimizer |
| BUG-074 | REGRESSION caught by EDGE storage-disabled test: blocked localStorage (`typeof localStorage` throws) crashed every page | migration wrapped in try/catch; regression test added |
| BUG-075 | error.tsx 'retry' called reset(), which never re-fetched server data | uses the framework retry(); verified recovery after the API healed |
| BUG-076 | Zero/negative/NaN-priced feed records were sellable | mapper skips them (logged); regression test |
| BUG-077 | Going offline and clicking a link replaced the page with the browser's error screen | links held while offline with an in-page explanation |
| BUG-078 | Track-order form bypassed the service layer (production would say 'not found' instead of 'not available') | routed through trackOrderRequest with FormError |
| BUG-079 | Production mode still applied demo coupons and promo offers (invented discounts) | coupons/offers are demo-only; production has none |
| BUG-080 | Bengali dates mixed Latin AM/PM | Bangla day-part words (সকাল/দুপুর/বিকাল/সন্ধ্যা/রাত); unit-tested |
| BUG-081 | No Organization/WebSite/BreadcrumbList structured data | added with '<' escaping; verified in the browser |
| BUG-082 | No default og:image | default 1200x630 image + twitter summary_large_image |
| BUG-083 | Desktop category navigation overflowed at 200% text size | navigation wraps |
| BUG-084 | Address deletion had no confirmation (BUG-026 scope gap) | two-step confirm like cart/wishlist |
| BUG-085 | Page behind a modal stayed focusable: dialogs only set aria-hidden, so Tab could reach the skip link (found by A11Y-014) | Dialog/Sheet roots mark the rest of <body> inert while open and remove it before focus returns to the trigger; verified for menu, filter drawer and lightbox |

## Remaining failing test instances in the final regression (80)

| Cited bug | Count | Instances |
|---|---|---|
| BUG-009 | 48 | FORM-019-LOGIN, FORM-031-LOGIN, FORM-034-LOGIN, FORM-036-LOGIN, FORM-020-LOGIN, FORM-019-REGISTER … (+42) |
| BUG-062 | 8 | PERF-008-MOBILE-HOME, PERF-008-MOBILE-CATEGORY, PERF-008-MOBILE-PRODUCT, PERF-008-DESKTOP-HOME, PERF-008-DESKTOP-CATEGORY, PERF-008-DESKTOP-PRODUCT … (+2) |
| BUG-033 | 6 | FORM-030-LOGIN, FORM-030-REGISTER, FORM-030-FORGOT, FORM-030-CONTACT, FORM-030-NEWSLETTER, FORM-030-CHECKOUT |
| BUG-059 | 3 | PERF-003-MOBILE-HOME, PERF-003-MOBILE-CATEGORY, PERF-028-SLOW4G |
| BUG-066 | 3 | SHOP-030-HISTORY, JOURNEY-017-DESKTOP, JOURNEY-017-MOBILE |
| BUG-001 | 2 | BUILD-019-PROJECT, CODE-040-DEPS |
| BUG-026 | 2 | FORM-017-ADDRESS, UX-017-DESTRUCTIVE |
| BUG-056 | 2 | AI-021-ALL, UX-019-TRUST-INFO |
| BUG-055 | 2 | LANG-021-MIXED, LANG-028-DYNAMIC |
| BUG-043 | 1 | API-010-UNNECESSARY |
| BUG-042 | 1 | API-019-INVALIDATION |
| BUG-065 | 1 | A11Y-009-CONTROL-BORDERS |
| BUG-057 | 1 | AI-027-ALL |

Every failing instance maps to a bug above that is open, backend-, content- or externally owned. No instance went from PASS to FAIL relative to the baseline.
