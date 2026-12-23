
## A09 analysis of the 58 PASS -> FAIL rows (2026-12-23 16:50)

The baseline's final status for many rows came from the re-evaluation passes of the original session; several phase scripts here still write their original hard-coded findings (text describing the pre-fix demo app). Each row was classified against the current code or a live check:

| Group | Rows | Verdict |
|---|---|---|
| Static findings from the original phase scripts, not measured: FUNC-001-HOME, SEO-013, AI-002/005/006/007/009/015/016/022/023/028/031, API-001/002/025, CODE-013/021, SEC-008, SEO-018, DEPLOY-003/021, NAV-013 (x3), UI-031, FORM-031, STATE-004/005/006/007/018 | 32 | Not regressions. Spot checks: JSON-LD is escaped (`.replace(/</g, "\\u003c")` in `json-ld.tsx`, product page) so SEC-008/SEO-018 are false; `process.env` is used (CODE-021 false); the catalogue comes from the API in production mode. Placeholder site URL / contact data (DEPLOY-003/021, NAV-013, UI-031, SEO-013) are deploy configuration (`NEXT_PUBLIC_SITE_URL`, `src/config/site.ts`), known and tracked by A10. |
| Soft-404 on first request: SEO-022, NAV-025, STATE-017 (x2), EDGE-016 | 5 | Not reproduced. Live check on the production build (:3209): unknown `/product/*` and `/category/*` return 404 on the first request (3/3 each). Evidence text is "Phase 01 curl" from the original session. |
| Guest `/account/*` SEO rows: SEO-001 (x6), SEO-002 (x6), SEO-003 (x5) | 17 | Title/description shared with `/login` is intended (guest account pages show the sign-in form, noindex). The 2 `<h1>` is real: **FS-006** (Low, A08). |
| JOURNEY-012/013/014 desktop | 3 | Real UX issue: the mega menu opens under the resting pointer after clicking a category in the bar and covers "add to cart": **FS-007** (Low, A07). Mobile journey passes, checkout completes. |
| A11Y-019-PRODUCT (200% root font, 377/375 px at 375 px) | 1 | Same 2 px overflow as baseline BUG-064 (baseline row had been re-evaluated to PASS); minor, left with BUG-064. |

Cross-browser harness (`xbrowser`): checkout journey reaches the success page on Chrome and Edge and the order is read from `kroybela-orders` (A07 reported the stale `bajarplus-orders` key; fixed in the baseline copy `qa-reports/tests/xbrowser.cjs`; this copy already used the new key). The `pw-chromium` entry fails to launch: the harness's playwright-core expects a Chromium build that is not installed (harness environment, not the app).

Not executed (420): steps excluded on purpose (`logs/excluded-steps.json`: `:3000` dev-server checks, Lighthouse, fixture builds) and rows whose collectors are not in this pipeline.
