# Regression comparison (full-stack phase)

Generated 2026-12-23T10:42:12.244Z by `qa-reports/fullstack/regression/tests/compare-results.cjs`.
Baseline: `qa-reports/final-regression/logs/results.json` (frozen, not modified). Current: `qa-reports/fullstack/regression/logs/results.json`
(demo-mode production build `.next-a09` on :3209, harness copied to `qa-reports/fullstack/regression/tests`).

## Totals by original instance id

| Status | Baseline | Current |
|---|---|---|
| PASS | 2390 | 2071 |
| FAIL | 80 | 127 |
| BLOCKED | 122 | 60 |
| NOT_TESTED | 16 | 6 |
| N/A | 173 | 98 |
| NOT_EXECUTED (in baseline, not re-run) | - | 420 |
| Total | 2781 | 2362 |

Transitions: PASS -> PASS: 2070; PASS -> NOT_EXECUTED: 250; N/A -> N/A: 98; N/A -> NOT_EXECUTED: 75; BLOCKED -> NOT_EXECUTED: 67; FAIL -> FAIL: 65; PASS -> FAIL: 58; BLOCKED -> BLOCKED: 51; FAIL -> NOT_EXECUTED: 15; NOT_TESTED -> NOT_EXECUTED: 13; PASS -> BLOCKED: 9; BLOCKED -> FAIL: 4; NOT_TESTED -> NOT_TESTED: 3; PASS -> NOT_TESTED: 3; - -> PASS: 1.

## PASS -> FAIL regressions (58)

| id | phase | actual | evidence |
|---|---|---|---|
| A11Y-019-PRODUCT | 12 | root font 200%: scrollWidth/clientWidth 377/375 at 375px, 1440/1440 at 1440px [final regression re-evaluation; baseline FAIL BUG-064] | logs/reeval-d.json (f200) |
| AI-002-ALL | 16 | Seeded orders, bundled catalogue fallback, geography/coupons/brands are static data | see bug |
| AI-005-ALL | 16 | src/data holds mock products/orders/reviews/coupons; UI discloses simulation only on login and the bKash option | see bug |
| AI-006-ALL | 16 | All 184 products come from the DummyJSON demo feed; prices from a placeholder USD rate | see bug |
| AI-007-ALL | 16 | Reviews are the demo feed's (English) reviews; ratings likewise | see bug |
| AI-009-ALL | 16 | 0 href='#'; social links point to generic root domains | see bug |
| AI-015-ALL | 16 | dependencies not referenced by source or config: 3 [final regression re-evaluation; baseline FAIL BUG-058] | logs/codecheck.json |
| AI-016-ALL | 16 | no duplicate component files; no unreachable duplicates [final regression re-evaluation; baseline FAIL BUG-058] | logs/codecheck.json |
| AI-022-ALL | 16 | 3 invented named customers with quotes and ratings | see bug |
| AI-023-ALL | 16 | Stats block and urgency countdown are placeholders/invented | see bug |
| AI-028-ALL | 16 | geography, coupons, brands, orders hard-coded | see bug |
| AI-031-ALL | 16 | Support phone/email, socials, address, domain are placeholders | see bug |
| API-001-ENDPOINT | 08 | BASE_URL = 'https://dummyjson.com' hard-coded; no env | src/services/remote/dummyjson.ts:11 |
| API-002-ENV | 08 | No environment variables exist; only one hard-coded host | grep process.env (0 hits) |
| API-025-MISSING-PROPS | 08 | Mapper throws; whole feed dropped (BUG-035) | logs/api-modes.json |
| CODE-013-DUPLICATE | 15 | duplicate component file names: 1 [final regression re-evaluation; baseline FAIL BUG-058] | logs/codecheck.json |
| CODE-021-ENV | 15 | No process.env anywhere; hard-coded hosts | grep |
| DEPLOY-003-DEV-URLS | 23 | No localhost URLs in source; placeholder https://www.example.com is used for site URL, sitemap and robots | logs/sitemap.xml |
| DEPLOY-021-SITEMAP-DOMAIN | 23 | Sitemap <loc> uses www.example.com | logs/sitemap.xml |
| EDGE-016-SLUGS | 09 | 404 after first request; first request 200 (BUG-003); malformed encoding 500 (BUG-040) | logs/nav.json |
| FORM-031-TRACK | 06 | Lookup runs against seeded local data; there is no backend request, failure path or CRM | logs/forms-c.json |
| FUNC-001-HOME | 05 | 25 buttons; no-effect: সব ক্যাটাগরি (already-active/disabled state, benign); search button with empty input has no effect (BUG-028) | logs/func-a.json |
| JOURNEY-012-DESKTOP | 22 | locator.click: Timeout 30000ms exceeded. | logs/journey.json, screenshots/journey-*.png |
| JOURNEY-013-DESKTOP | 22 | locator.click: Timeout 30000ms exceeded. | logs/journey.json, screenshots/journey-*.png |
| JOURNEY-014-DESKTOP | 22 | locator.click: Timeout 30000ms exceeded. | logs/journey.json, screenshots/journey-*.png |
| NAV-013-Facebook পেজ | 04 | Placeholder root domain, not a profile (src/config/site.ts placeholder) | logs/nav.json |
| NAV-013-Instagram পেজ | 04 | Placeholder root domain, not a profile (src/config/site.ts placeholder) | logs/nav.json |
| NAV-013-YouTube পেজ | 04 | Placeholder root domain, not a profile (src/config/site.ts placeholder) | logs/nav.json |
| NAV-025-UNKNOWN-SLUG-FIRST | 04 | 200 on first request (soft-404), 404 afterwards (see BUG-003) | curl transcript in Phase 01 notes |
| SEC-008-JSONLD | 14 | Plain JSON.stringify inside dangerouslySetInnerHTML | page.tsx:182 |
| SEO-001-_account | 13 | 'লগইন \| ক্রয়বেলা' shared with 5 other route(s) | logs/crawl.json |
| SEO-001-_account_addresses | 13 | 'লগইন \| ক্রয়বেলা' shared with 5 other route(s) | logs/crawl.json |
| SEO-001-_account_orders | 13 | 'লগইন \| ক্রয়বেলা' shared with 5 other route(s) | logs/crawl.json |
| SEO-001-_account_orders_does_not_exist | 13 | 'লগইন \| ক্রয়বেলা' shared with 5 other route(s) | logs/crawl.json |
| SEO-001-_account_profile | 13 | 'লগইন \| ক্রয়বেলা' shared with 5 other route(s) | logs/crawl.json |
| SEO-001-_login | 13 | 'লগইন \| ক্রয়বেলা' shared with 5 other route(s) | logs/crawl.json |
| SEO-002-_account | 13 | meta description present; shared with another route: true [final regression re-evaluation; baseline FAIL BUG-050] | logs/crawl.json |
| SEO-002-_account_addresses | 13 | meta description present; shared with another route: true [final regression re-evaluation; baseline FAIL BUG-050] | logs/crawl.json |
| SEO-002-_account_orders | 13 | meta description present; shared with another route: true [final regression re-evaluation; baseline FAIL BUG-050] | logs/crawl.json |
| SEO-002-_account_orders_does_not_exist | 13 | meta description present; shared with another route: true [final regression re-evaluation; baseline FAIL BUG-050] | logs/crawl.json |
| SEO-002-_account_profile | 13 | meta description present; shared with another route: true [final regression re-evaluation; baseline FAIL BUG-050] | logs/crawl.json |
| SEO-002-_login | 13 | meta description present; shared with another route: true [final regression re-evaluation; baseline FAIL BUG-050] | logs/crawl.json |
| SEO-003-_account | 13 | 2 h1 | logs/crawl.json |
| SEO-003-_account_addresses | 13 | 2 h1 | logs/crawl.json |
| SEO-003-_account_orders | 13 | 2 h1 | logs/crawl.json |
| SEO-003-_account_orders_does_not_exist | 13 | 2 h1 | logs/crawl.json |
| SEO-003-_account_profile | 13 | 2 h1 | logs/crawl.json |
| SEO-013-ROBOTS | 13 | Allow /; Disallow /account /cart /checkout /wishlist /login /register /forgot-password /api/; Sitemap points to www.example.com | robots.txt |
| SEO-018-ESCAPING | 13 | Plain JSON.stringify without escaping | src/app/(shop)/product/[slug]/page.tsx:182 |
| SEO-022-SLUG | 13 | First request 200 (soft-404), subsequent 404 | Phase 01 curl |
| STATE-004-API-EMPTY | 07 | Pages still show 11 product card(s): empty feed is treated as a failure and sample catalogue is substituted | logs/api-modes.json |
| STATE-005-API-PARTIAL | 07 | Mapper threw 'n/a'; whole catalogue dropped, mock shown (11 card) | logs/api-modes.json |
| STATE-006-API-PARTIAL | 07 | Mapper threw 'n/a'; whole catalogue dropped, mock shown (11 card) | logs/api-modes.json |
| STATE-007-API-PARTIAL | 07 | Mapper threw 'n/a'; whole catalogue dropped, mock shown (11 card) | logs/api-modes.json |
| STATE-017-FASHION-INTERMITTENT | 07 | 404 on ~12 fresh instances; not reproducible from 18:20 (12 instances 200). Unverified cause. | logs/api-modes.json, logs/server-dbg-*.log |
| STATE-017-SLUG-FIRST | 07 | First response is 200 (soft-404), later 404 | Phase 01 curl evidence |
| STATE-018-API-PARTIAL | 07 | Mapper threw 'n/a'; whole catalogue dropped, mock shown (11 card) | logs/api-modes.json |
| UI-031-ALL | 02 | Footer on every page shows +880 9612-000000, support@example.com, generic social URLs (facebook.com/instagram.com/youtube.com root). | logs/ui-extra.json |

## Other status changes (17)

| id | phase | from | to | actual |
|---|---|---|---|---|
| DEPLOY-002-CONFIG | 23 | BLOCKED | FAIL | No environment-based production configuration exists |
| DEPLOY-020-REQUIREMENTS | 23 | BLOCKED | FAIL | Real business details (domain, phone, email, address, hours, socials, stats) are still placeholders; the owner has said they will supply them |
| EDGE-005-30S | 09 | PASS | NOT_TESTED | Same 8s timeout path as EDGE-004 (a 30s stub would be cut at 8s); not run separately |
| EDGE-008-LONG-TITLES | 09 | PASS | BLOCKED | BLOCKED: the production server serves the build-time cached catalogue, so an injected feed (QA fetch stub) was never used (the two runs show unpatched data). Ne |
| EDGE-009-LONG-DESC | 09 | PASS | BLOCKED | BLOCKED: the production server serves the build-time cached catalogue, so an injected feed (QA fetch stub) was never used (the two runs show unpatched data). Ne |
| EDGE-010-NO-IMAGE | 09 | PASS | BLOCKED | BLOCKED: the production server serves the build-time cached catalogue, so an injected feed (QA fetch stub) was never used (the two runs show unpatched data). Ne |
| EDGE-011-ZERO-PRICE | 09 | PASS | BLOCKED | BLOCKED: the production server serves the build-time cached catalogue, so an injected feed (QA fetch stub) was never used (the two runs show unpatched data). Ne |
| EDGE-012-UNAVAILABLE | 09 | PASS | BLOCKED | BLOCKED: the production server serves the build-time cached catalogue, so an injected feed (QA fetch stub) was never used (the two runs show unpatched data). Ne |
| EDGE-015-1000-ITEMS | 09 | PASS | BLOCKED | BLOCKED: the production server serves the build-time cached catalogue, so an injected feed (QA fetch stub) was never used (the two runs show unpatched data). Ne |
| JOURNEY-011-DESKTOP | 22 | PASS | BLOCKED | No product in the live catalogue has variants |
| JOURNEY-011-MOBILE | 22 | PASS | BLOCKED | No product in the live catalogue has variants |
| NAV-011-/login?next=%2Flogin | 04 | - | PASS | 200 -> /login?next=%2Flogin |
| SEO-012-URLS | 13 | BLOCKED | FAIL | All 209 paths return 200 locally, but every <loc> uses https://www.example.com |
| SEO-028-DOMAIN | 13 | BLOCKED | FAIL | https://www.example.com in sitemap, robots, metadataBase |
| STATE-011-HANG | 07 | PASS | BLOCKED | Simulator artefact: the QA fetch stub ignores the abort signal so a true hang cannot be reproduced; real fetch would honour the 8s signal |
| STATE-019-ALL | 07 | PASS | NOT_TESTED | Could not force a render error without modifying code. src/app/(shop)/error.tsx has an 'আবার চেষ্টা করুন' reset button and home link (source only, not exercised |
| STATE-021-ALL | 07 | PASS | NOT_TESTED | Not exercised (see STATE-019); no global-error.tsx exists for root-layout failures |

## Not executed in this run (420)

Steps deliberately excluded, with reasons: `build-003` (npm ci --dry-run touches the shared install (rule 5)); `devcheck` (targets the user's next dev on :3000 (not ours)); `dev-net` (targets the user's next dev on :3000 (not ours)); `lighthouse` (writes into baseline qa-reports/logs; performance owned by A07); `fixtures` (writes into baseline qa-reports/logs; ~25 extra builds); `fixtures2` (same as fixtures); `coldstart3` (writes into baseline qa-reports/logs).
Instances whose producing step did not run are listed in `logs/comparison.json` (`changed[].to == "NOT_EXECUTED"`).

## New full-stack instances (298)

Counts: PASS 265, FAIL 3, NOT_TESTED 30. Ids: `FS-E2E-<test id>-<project>` (Playwright), `FS-API-<test id>` (Jest). Full list in `logs/comparison.json`.

### Failing new instances

| id | title | error |
|---|---|---|
| FS-E2E-A11Y-firefox | A11Y checkout with a cart and cart with items | TimeoutError: locator.click: Timeout 15000ms exceeded. Call log:   - waiting for getByTestId('place-order')  |
| FS-E2E-support-chromium-mobile | support user cannot open settings or administration and the API refuses | Error: expect(locator).toBeVisible() failed  Locator: getByRole('navigation', { name: 'অ্যাডমিন মেনু' }).getByRole('link', { name: 'যোগাযোগ' }) Expected: visible Timeout: 10000ms Error: element(s) not |
| FS-E2E-J-CART-01-chromium-mobile | J-CART-01 add to cart from the product page, change quantity, remove | Error: expect(received).toBe(expected) // Object.is equality  Expected: 2 Received: 3  Call Log: - Timeout 10000ms exceeded while waiting on the predicate |
