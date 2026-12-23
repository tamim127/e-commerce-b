# Release recommendation (Agent 09, QA, 2026-12-23, updated 17:45 after the re-test pass)

## Verdict: NO-GO for production (narrowly). GO for staging / the public demo.

After the re-test pass, every Playwright journey passes on all 4 projects: Chromium desktop, Chromium mobile (Pixel 7), Firefox and WebKit. That includes sandbox payment on WebKit and the new admin reconcile case. The backend e2e suite now passes in any order. Of the defects A09 filed today, 7 are verified fixed (FS-001 to FS-007). FS-008 is reopened: the duplicate is fixed, but a cart line was still lost once in 24 targeted runs.

Remaining blockers for production:

| Item | Severity | Owner | Why it blocks |
|---|---|---|---|
| FS-008 (reopened) | Medium | A08 | A cart line can still be lost (1 in 24 targeted runs, Firefox) when the customer leaves the product page while "add to cart" is in flight. The quantity-3 duplicate is fixed. The customer sees an empty cart and can add the item again, so the impact is lower than before. If the owner accepts that residual risk, this item stops being a blocker. |
| Payment end to end | - | A05 / owner | The SSLCommerz IPN signature fix (A05, "verify_sign mismatch") is not re-verified with a real sandbox IPN. The return route and validation API were proven on the public demo by A11. Storefront card/bKash/Nagad routing still needs the A05/owner decision. |
| Production topology | - | A10 | FS-101 is verified on the Cloudflare tunnel topology (TL/A11), not behind a production TLS proxy. Redis, backups and the TLS proxy still need a staging check. |

## Not blocking

| ID | Severity | Owner | Note |
|---|---|---|---|
| FS-102 | Low | TL | Builds with `NEXT_DIST_DIR` add lines to `tsconfig.json`. |
| Watch: J-CAT-04 webkit | - | A07 | Enter in the header search did not navigate once (1 in 26 webkit runs); 20/20 on repeat. Not filed. |

Verified fixed today: FS-001, FS-002, FS-003, FS-004, FS-005, FS-006, FS-007 (evidence in `engineering/DEFECTS.md`, section "A09 re-test pass"). FS-101 fixed per TL/A11 (not re-tested by A09).

## Evidence

| Suite | Result |
|---|---|
| Playwright full-stack, re-test run `run-2026-12-23T10-54-54-026Z`, 256 tests | 231 pass, 1 fail, 24 skipped: chromium-desktop 63/0/1, chromium-mobile 57/0/7, firefox 56/0/8, webkit 55/1/8. The 1 failure is J-CAT-04 on webkit (flake, 20/20 on repeat). `web.log`: no `Failed to proxy`. |
| Defect regression spec `e2e/customer/regressions.spec.ts` (x3, 4 projects, twice) | FS-004 24/24, FS-006 24/24, FS-007 18/18 (desktop), FS-008 23/24 |
| Backend e2e, all suites, two fixed orders on a fresh DB | 145 pass, 2 skipped, 0 fail in each order |
| Backend unit / frontend Vitest (earlier today) | 351 pass / 153 pass |
| Coverage (lines, earlier today) | backend e2e 87.7% (branches 64.1%), backend unit 48.3%, frontend unit 18.5% |
| Regression matrix (earlier today) | 2,071 PASS of 2,362 executed; the 58 PASS->FAIL rows analysed in `qa-reports/fullstack/REGRESSION_COMPARISON.md` |

Details: `engineering/TEST_COVERAGE_REPORT.md`, `engineering/DEFECTS.md`.

## Conditions for GO

1. FS-008 lost-line variant fixed (or accepted by the owner), and the regression spec green 3x on all projects.
2. One real SSLCommerz sandbox payment with IPN accepted (A05 signature fix) on the release build, and the payment-method routing decided.
3. Full-stack suite green on all 4 projects twice in a row on the release commit.
4. Staging deploy with the production TLS proxy, Redis and backups checked (A10 checklist), including a two-client rate-limit check for FS-101.

## TL update (2026-12-23, before the re-test pass)
- FS-101: implemented on the API (D14, A01) and web (A08), plus the internal-caller bucket for cached catalogue reads (D15). Verified at runtime by A11 through the live Cloudflare tunnel: a forged X-Forwarded-For was ignored (session recorded the real public IP) and 7 bad logins with different forged headers gave 401 x5 then 429. Status: fixed, verified on the tunnel topology (TRUST_PROXY=1). Not yet verified behind a production TLS proxy.
- SSLCommerz sandbox: owner credentials verified (sslcommerz-live spec 2/2). A11 ran two real sandbox payments through the storefront on the public demo: KB-261223-H6Y2PB PAID (via return route + validation API), KB-261223-CZQ2SS FAILED (not paid). Open: IPN rejected with "verify_sign mismatch" (A05 fixing); success-page heading on failed payments fixed by A08 (not yet redeployed).
