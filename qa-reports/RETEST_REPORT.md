# RETEST REPORT

Target: production build on http://localhost:3100 (`next build` + `next start`), Windows 11, Chrome 159 / Playwright 1.63 unless noted. Isolated dev servers (own `distDir`) for the fixture runs.

## What was re-run

| Area | How | Result |
|---|---|---|
| Route crawl (original 105 loads: 35 routes x 375/768/1440) | `crawl.cjs` vs `crawl-initial.json` | 105 loads, 0 load errors, 96 x 200 / 9 x 404 (identical to before). Missing/duplicate h1: 18 -> 0. No canonical: 105 -> 0. No og:title: 90 -> 0. Horizontal overflow: 0 -> 0. Page errors: 0 -> 0. Console messages: 9 -> 9 (all are the browser's own "404" line for the 9 intentional 404 loads). |
| Responsive sweep (19 viewports x 13 pages = 247 cells, 15 breakpoint edges x 3 = 45, 15 landscape) | `resp-sweep.cjs` | 0 cells with horizontal overflow, clipped text or off-screen elements, before and after (the original sweep also had 0; it did not measure the issues fixed here). Tab bar present on the same pages as before. |
| Accessibility (axe 4, tags wcag2a/aa, 21a/aa, 22aa, best-practice) | 13 pages x 375/768/1440 = 39 scans | **0 violations** (before: color-contrast, heading-order, and others). Automated only; this is not a WCAG conformance claim. |
| Lighthouse (3 runs/page, medians) | `lh.mjs`, mobile and desktop | see BEFORE_AFTER_REPORT.md |
| Cross-browser | `xbrowser.cjs` on Playwright Chromium, Chrome, Edge, Firefox, WebKit | ran to completion on all five. Per-browser pass/fail was not re-tabulated. |
| User journeys | `journey.cjs` desktop + mobile | 20 of 22 steps pass; J-011 (select variant) is N/A because the live catalogue has no variant products (variants are unit-tested). Order placed, order number shown. J-017: new guest order is not in history (BUG-066, backend). |
| Security headers + CSP | curl, `csp.cjs` | headers present; 0 CSP violations on 8 pages |
| Touch / lightbox / layout fixes | `retest-a.cjs`, `a11y-focus.cjs`, `verify-small*.cjs`, `spot.cjs`, `f200.cjs`, `longq.cjs` | per-bug evidence in FIX_REPORT.md |
| Production mode | separate production-mode build, `prodmode.cjs` | no seeded orders, no testimonials, no placeholder contact data or stats, no sample catalogue, login shows service-unavailable instead of succeeding |
| Cold starts (BUG-037) | 6 fresh servers x 6 requests | no soft-404, no intermittent 404 |
| Layout shift | 20 loads in a Lighthouse-like Chrome, 400kbps/4x-CPU mobile run | desktop shift 0/20 (was ~15-20%); throttled mobile CLS 0.14 -> 0 |

## Fixture scenarios (previously BLOCKED tests)

Local mock feed + isolated `next dev` per scenario via `DEMO_FEED_URL` and `NEXT_DIST_DIR` (test-only variables, ignored in production mode). Mobile 390x844 plus the home, a category, search and a product page.

| Fixture | Result |
|---|---|
| 300-character product title | no horizontal overflow; product page renders and title wraps |
| Product images missing / unreachable URL | no broken image with a src; placeholder shown (2 srcless decorative <img> remain on home) |
| Empty catalogue | all pages 200; empty states on search and category; no crash |
| Single product | pages render; category shows the empty state for categories without products |
| 1,000 synthetic products | pages render; 230 products in /category/fashion |
| Missing/null fields in 7 records + a null record | 3 records skipped and logged, rest of the catalogue rendered |
| Every product out of stock | pages render (purchase-button behaviour for sold-out items not separately asserted) |
| API HTTP 500, HTML garbage, 12s response | demo mode falls back to sample data and logs every failure; production never shows sample data. Failing feed is re-called per request (see BUG-036) |
| Product title with closing-script and onerror payload | no script runs, JSON-LD stays valid |
| Variants | still unit-tested only; no browser fixture was built |

## Not re-run (honest scope)

- The full original 26-phase protocol and its 2,780-instance result store.
- Safari on a real device, real screen readers, real touch hardware (CDP touch events only).
- Lighthouse on pages other than home, one category, one product.
- Scroll restoration in Firefox/WebKit.
- A load/soak test beyond the 1,000-product fixture.

## Regressions caught by the retest and fixed

CLS 0.84 intermittently on desktop home (skeleton shorter than viewport; traced via CDP layout-shift sources) and CLS 0.14 on throttled mobile (font swap); CSP blocking zod; duplicate search ids; production build failing with an empty catalogue; `Date.now()` in a cached component making a section stream late.
