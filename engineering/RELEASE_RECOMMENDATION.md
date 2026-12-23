# Release recommendation (Agent 09, QA, 2026-12-23)

## Verdict: NO-GO for production. GO for a staging / internal preview.

The core customer journeys (browse, search, cart, wishlist, register/login, guest COD checkout, order tracking, sandbox payment, admin order handling) pass on Chromium desktop, Chromium mobile (Pixel 7), Firefox and WebKit (WebKit sandbox payment excepted, FS-005), and the backend suites are green with high e2e coverage of the critical modules. Production is blocked by one High defect (FS-101), two Medium defects on the request/cart path (FS-003, FS-008) and by things that could not be tested here (real payment gateway, real email, production infrastructure).

## Blocking (must be fixed or explicitly accepted before production)

| ID | Severity | Owner | Why it blocks |
|---|---|---|---|
| FS-101 | High | A01 + A08 (+A10 docs) | Behind the Next proxy every request has the same client IP, so per-IP rate limits (login, register, contact, track order, global) are one shared bucket: one client can lock out every customer. Fix in progress (D14); must be verified at runtime with two clients. |
| FS-003 | Medium | A01 | Random 500s on browser API calls through the storefront proxy (ECONNRESET keep-alive race). Seen once in 126 Chromium tests; under real traffic this hits cart/checkout. One-line fix (`keepAliveTimeout`). |
| FS-008 | Medium | A08 | Cart line duplicated (qty 1 -> 3) or lost when the customer leaves the product page while "add to cart" is still in flight; start-up cart syncs are not serialized. Wrong quantities can reach checkout. Seen twice in the final run (chromium-mobile, firefox). |
| Not tested | - | owner / A05 | Real SSLCommerz sandbox and live payment (no credentials here); storefront card/bKash/Nagad still route to disabled providers (A05 decision pending). Only COD and the dev sandbox were exercised. |
| Not tested | - | A10 | Production topology (TLS proxy, X-Forwarded-For, Redis required in production, backups) has not run end to end outside local compose. |

## Not blocking (fix soon, release can carry them)

| ID | Severity | Owner | Note |
|---|---|---|---|
| FS-002 | Medium | A03 (A01) | Backend e2e suites depend on run order (roles truncated by foundation.e2e). CI is green only by ordering; a re-order makes it red. Test-only. |
| FS-004 | Low | A08 | Wishlist removal clicked before the session is known is lost and comes back. |
| FS-005 | Low | A05 (A01) | Sandbox payment page fails in WebKit over plain http (CSP upgrade-insecure-requests). Dev/test only; blocks Safari-engine payment tests. |
| FS-006 | Low | A08 | Guest `/account/*` pages have two `<h1>` (login form inside the account shell). |
| FS-007 | Low | A07 | Desktop mega menu opens under a resting pointer after a category click and covers page content. |
| FS-102 | Low | TL | Builds with `NEXT_DIST_DIR` add lines to `tsconfig.json`. |

FS-001 (header cart link a11y) is VERIFIED fixed.

## Evidence

Numbers and commands: `engineering/TEST_COVERAGE_REPORT.md` ("Results"). Defects with evidence: `engineering/DEFECTS.md`.

| Suite | Result |
|---|---|
| Playwright full-stack, final run, 252 tests | 223 pass, 3 fail, 26 skipped (chromium-desktop 62/0, chromium-mobile 54/2, firefox 54/1, webkit 53/0). 2 failures = FS-008, 1 = test timing (fixed); the 5 fixed tests then passed 20/20 on all projects. |
| Backend e2e (one run) | 139 pass, 2 skipped, only in a favourable order (FS-002) |
| Backend unit / frontend Vitest | 351 pass / 153 pass |
| Coverage (lines) | backend e2e 87.7% (branches 64.1%), backend unit 48.3%, frontend unit 18.5% |
| Regression matrix | 2,071 PASS of 2,362 executed; 58 PASS->FAIL analysed: 2 real Low defects (FS-006, FS-007), others stale findings or not reproducible |

## Conditions for GO

1. FS-101 fixed and verified at runtime (two clients behind the proxy get separate buckets).
2. FS-003 and FS-008 fixed; a full-stack run on all 4 projects shows no `Failed to proxy` in `web.log`.
3. One real SSLCommerz sandbox payment end to end (owner credentials, tunnel) and the payment-method routing decision (A05).
4. Full-stack suite green on all 4 projects twice in a row on the release commit, plus `npm run test:e2e` green in a shuffled order (FS-002).
5. Staging deploy with TLS proxy, Redis and backups checked (A10 checklist).

## TL update (2026-12-23, after this report)
- FS-101: implemented on the API (D14, A01) and web (A08), plus the internal-caller bucket for cached catalogue reads (D15). Verified at runtime by A11 through the live Cloudflare tunnel: a forged X-Forwarded-For was ignored (session recorded the real public IP) and 7 bad logins with different forged headers gave 401 x5 then 429. Status: fixed, verified on the tunnel topology (TRUST_PROXY=1). Not yet verified behind a production TLS proxy.
- SSLCommerz sandbox: owner credentials verified (sslcommerz-live spec 2/2). A11 ran two real sandbox payments through the storefront on the public demo: KB-261223-H6Y2PB PAID (via return route + validation API), KB-261223-CZQ2SS FAILED (not paid). Open: IPN rejected with "verify_sign mismatch" (A05 fixing); success-page heading on failed payments fixed by A08 (not yet redeployed).
