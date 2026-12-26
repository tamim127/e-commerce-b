# Performance report (Agent 07, frontend performance) - 2026-12-23

## Method
- Builds: frozen snapshot of `src/`, `public/`, `tests/` (copy in the A07 scratchpad, `node_modules` junction), `next build` (Next 16.5.1, Turbopack, Cache Components) in demo mode, one `NEXT_DIST_DIR` per variant, all variants built from the same source copy. Served with `next start -p 3207`.
- Lighthouse: `qa-reports/tests/lh5.mjs`, 5 runs per page and form factor, median reported (min-max in brackets). Mobile = Lighthouse default (simulated slow 4G, 4x CPU, 412x823). Desktop = 40 ms RTT, 10 Mbit/s, no CPU slowdown. Pages: HOME `/`, CATEGORY `/category/fashion`, PRODUCT `/product/essence-mascara-lash-princess-1`.
- The machine was shared with other agents (builds, test suites): CPU load during the runs averaged 61-70% (max 100%). Differences under about 150 ms LCP or 5 perf points are within noise for one round of 5 runs; TBT is the most noise-sensitive metric.
- Bytes: `curl` of the HTML document (raw and gzip -9 size); 404 status from the response line.
- Functional re-checks on the final build: `qa-reports/tests/{scroll-matrix,a11y,resp-sweep,xbrowser}.cjs` (copies pointed at port 3207).

## What changed (A07)
| Change | Files | Effect |
|---|---|---|
| Rating stars: one masked element instead of 30 DOM nodes per rating | `src/components/shared/rating-stars.tsx`, `.rating-stars` in `src/app/globals.css` | home HTML 54.3 -> 46.9 KB gz, home DOM 2,773 -> 1,627 elements; category 48.0 -> 44.7 KB gz; pixel diff of 102 screenshots: only the cut edge of a partial star differs |
| Header back in the static shell (no Suspense around `<SiteHeader/>`); mobile menu gets the category tree and support phone as un-awaited promises; mega menu keeps its own boundary | `src/components/layout/site-header.tsx`, `mobile-navigation.tsx`, `mobile-navigation-sheet.tsx`, `src/app/(shop)/layout.tsx`, `src/app/not-found.tsx` | header paints with the first frame instead of >= 300 ms later; mobile home CLS 0.099 -> 0; desktop category CLS 0.055 -> 0 (table below) |
| `(shop)/not-found.tsx` + shared `NotFoundContent` | `src/app/(shop)/not-found.tsx`, `src/components/shared/not-found-content.tsx`, `src/app/not-found.tsx` | every (shop) page stops shipping a second header + footer copy in its RSC payload (bytes below) |
| Mobile menu support phone from `getSiteInfo()` (A08 request) | same header files | same markup and classes; Suspense fallback = configured value; screenshot of the open drawer identical before/after |

## Lighthouse: header variants (medians, 5 runs each)
A = tree at HEAD 2674437 (TL CI fix: whole header in Suspense). H = current tree. HD = H + hero not in Suspense + no `(shop)/loading.tsx` (measured only, NOT applied).

| Page / form | Variant | Perf | LCP ms | FCP ms | TBT ms | CLS | LCP render delay ms |
|---|---|---|---|---|---|---|---|
| mobile HOME | A | 87 [86-93] | 3682 [3168-3908] | 1368 | 92 | 0.099 | 510 |
| | H | 75 [72-93] | 3273 [3176-4184] | 1395 | 421 * | 0.000 | 414 |
| | HD | 91 [87-93] | 3186 [3177-3988] | 1374 | 57 | 0.000 | 291 |
| mobile CATEGORY | A | 91 [90-92] | 3388 | 1361 | 62 | 0 | 455 |
| | H | 91 [90-98] | 3390 | 1367 | 85 | 0 | 443 |
| | HD | 92 [84-99] | 3333 | 1367 | 43 | 0 | 325 |
| mobile PRODUCT | A | 98 | 2344 | 1363 | 41 | 0 | 289 |
| | H | 97 | 2348 | 1364 | 70 | 0 | 287 |
| | HD | 98 | 2359 | 1372 | 63 | 0 | 302 |
| desktop HOME | A | 100 | 610 | 376 | 0 | 0 | 328 |
| | H | 100 | 610 | 380 | 3 | 0 | 416 |
| | HD | 100 | 613 | 382 | 0 | 0 | 388 |
| desktop CATEGORY | A | 99 | 784 | 380 | 3 | 0.055 | 521 |
| | H | 100 | 780 | 372 | 0 | 0.000 | 468 |
| | HD | 96 | 835 | 406 | 126 * | 0 | 703 |
| desktop PRODUCT | A | 100 | 603 | 410 | 12 | 0 | 640 |
| | H | 100 | 502 | 375 | 0 | 0 | 356 |
| | HD | 100 | 503 | 375 | 0 | 0 | 394 |

\* TBT outliers coincide with CPU load peaks from other agents (H mobile home perf range 72-93; A on the same page earlier measured TBT 92).

Reading:
- H vs A: home mobile LCP -409 ms median and CLS 0.099 -> 0; desktop category CLS 0.055 -> 0, desktop product LCP -101 ms. Other pages equal within noise. H is kept.
- HD vs H: mobile home LCP a further -87 ms (render delay 414 -> 291 ms), other pages equal or noise. The gain is small and costs the route skeleton on client navigation for all (shop) routes. Not applied (team lead instruction); left as an option in "Not done".
- Previous baseline for reference (09:10, before any A07 change): mobile HOME 85 / LCP 3.61 s, CATEGORY 91 / 3.36 s, PRODUCT 93 / 2.36 s.

## 404 / not-found payload (HTML document, demo build)
N = current tree without `(shop)/not-found.tsx`; H = with it.

| URL | Status N / H | Raw bytes N -> H | Gzip N -> H |
|---|---|---|---|
| `/` | 200 / 200 | 582,531 -> 545,357 (-37.2 KB) | 48,480 -> 47,615 (-0.9 KB) |
| `/category/fashion` | 200 / 200 | 492,824 -> 419,451 (-73.4 KB) | 44,644 -> 43,553 (-1.1 KB) |
| `/product/essence-mascara-lash-princess-1` | 200 / 200 | 487,790 -> 450,615 (-37.2 KB) | 56,656 -> 55,962 (-0.7 KB) |
| `/about` | 200 / 200 | 192,156 -> 155,118 (-37.0 KB) | 21,931 -> 20,929 (-1.0 KB) |
| `/zzz` | 404 / 404 | 126,972 -> 126,447 | 15,302 -> 15,258 |
| `/product/x`, `/category/x` | 404 / 404 | 126,972 -> 126,447 | 15,302 -> 15,258 |

404 pages: one `<header>`, one `<footer>`, h1 "পাতাটি খুঁজে পাওয়া যায়নি", `noindex`. The raw saving is parse/hydration work on every page (the RSC payload no longer carries a second header + footer tree); gzip hides most of it on the wire.

## Dead-API production build (team lead requirement)
`NEXT_PUBLIC_APP_MODE=production API_INTERNAL_URL=http://localhost:4999 NEXT_DIST_DIR=.next-a07 next build` on the project tree: exit 0, twice (after the not-found change, and after the mobile-menu phone change). Catalogue sections log "API unreachable during build; this section renders at request time". Served: `/` 200, `/zzz` 404, one header per page. `.next-a07` deleted afterwards; tsconfig.json restored to its pre-build bytes (the build rewrote it with LF endings, content unchanged).

## Functional re-checks on the final build (H)
- Scroll restoration (`scroll-matrix`): 36/36 rows (Chromium, Firefox, WebKit x desktop/mobile x 6 listing states) restored within 40 px on all 3 cycles.
- Accessibility (`a11y`, axe wcag2a/aa, 21aa, 22aa, best-practice): 0 violations on 39 page/viewport combinations (13 pages x 375/768/1440). Earlier QA run had color-contrast, heading-order and page-has-heading-one findings; all gone. Lightbox focus trap 6/12 Tab stops inside (was 1/12); text-resize clipping 0 (was 5-6 on home/product); horizontal overflow at 200% text remains (same as before).
- Responsive (`resp-sweep`): 307 checks (19 viewports x 13 pages, 15 breakpoints, 5 landscape), 0 horizontal overflow, 0 off-screen elements, 0 clipped text.
- Cross-browser (`xbrowser`, Playwright Chromium, Chrome, Edge, Firefox, WebKit): CSS support, fonts, grid columns (2/3/5 at 375/768/1440) and overflow all pass. Same known harness failures as the earlier run (Chrome/Edge `history` goForward protocol error, Chrome wishlist navigation interrupted, Firefox mega-menu hover timeout). New `journey` failure in all browsers is a stale harness assertion: it reads localStorage key `bajarplus-orders`, renamed to `kroybela-orders` (`src/stores/storage-keys.ts`); the journey itself reached `/checkout/success`. QA owner (A09) should update the key.
- Mobile drawer phone and 404: link markup/classes identical before/after, drawer screenshot byte-identical, 12 category links.
- A08's recent edits (footer business info, flash sale window, product card category name, newsletter text, mega menu/home showcase categories) were in the checked build; none of the checks above regressed.

## Font: Hind Siliguri -> Anek Bangla (owner request, TL decision, 2026-12-23 evening)
What changed: `src/app/layout.tsx` loads `Anek_Bangla` (next/font/google, variable wght 100-800, subsets bengali + latin, `display: "swap"`, CSS variable `--font-bn` unchanged). `src/app/globals.css`: `word-spacing: 0.07em` on every element, because Anek Bangla's space is 0.16-0.18em wide (Hind Siliguri 0.23-0.25em) and Bengali words ran together; declared per element so it scales with each font size. Mail template font stack (`backend/src/modules/mail/templates.ts`) now names Anek Bangla first (mail clients fall back to Arial anyway).

Weights: the variable file covers 400/500 (body) and 600/700/800 (headings); weight 800 (`font-extrabold`) is now a real face instead of synthetic bold (BUG-043 resolved).

| Measure (demo build, same source except the font) | Hind Siliguri (before) | Anek Bangla (after) |
|---|---|---|
| woff2 files on first load (home, category, product, admin login; Playwright) | 8 | 2 |
| woff2 bytes on first load | 187,712 | 198,824 (+11 KB) |
| largest single font file | 40 KB (one Bengali weight) | 156 KB (Bengali variable) |
| Lighthouse font KB (mobile home) | 189.2 | 195.6 |
| Lighthouse mobile home LCP, 10 runs (sorted) | 3092-3094 (5x), 3094, 3094, 3551, 3578, 3627; median 3094 ms | 2712 (3x), 2714, 3842, 4061, 4061, 4063, 4063, 4063; median 3952 ms |
| Lighthouse mobile home CLS | 0 | 0 |
| Observed LCP, Chrome with CDP throttling (1.6 Mbit/s, 150 ms, CPU 4x), 3 runs | hero image at 2960-3000 ms (heading 1732-1928 ms) | hero image at 2316-2328 ms (heading 1568-1668 ms) |

Reading: in a real throttled browser the new font is faster (2 requests instead of 8, so the hero image is not queued behind font downloads): LCP -0.65 s. Lighthouse's simulated (lantern) LCP is bimodal for Anek Bangla: when the simulation makes the hero heading depend on the single 156 KB font file, LCP moves to ~4.06 s; otherwise 2.71 s. CPU load during the Lighthouse runs was low (25-29% avg), so this is the simulation, not noise. If the lab score matters more than field behaviour, the fallback is static weights (one ~56 KB file per weight, 5 weights used on home = more bytes in total); not done.

Visual check (before/after screenshots, desktop 1440x900 and mobile 390x844 at DPR 2: home, category, product, checkout with one item, admin login, open mobile menu): no clipped text (automated check: text ranges outside an overflow-hidden ancestor = 0 before and 0 after), no horizontal overflow, header category bar stays on one line at 1280/1366/1440 (ends at x=1093 instead of 1018). Page heights change by 0-23 px (Anek Bangla is slightly wider). The admin dashboard itself needs an API session (A07 has no API port); the admin login page was checked instead, it uses the same root font. Screenshots: A07 scratchpad `qa/screenshots/font/{BF,AF}-*.png`.

## Findings handed on
- Category LCP (~3.4 s mobile): the product grid is a dynamic Suspense section (awaits `searchParams`), revealed >= 300 ms after first paint by React's reveal throttle. Request to A08 in `engineering/DECISION_LOG.md`.
- Root cause of home LCP render delay: every completed Suspense boundary after the first ~12.8 KB of HTML is streamed hidden and revealed no earlier than 300 ms after the shell's first frame.

## Not done / pending owner decisions
- BUG-043 font weights: RESOLVED by the switch to Anek Bangla (variable font, real 800 face, 2 font files instead of 8-10).
- BUG-001 Next upgrade: next / eslint-config-next 16.5.3 available (installed 16.5.1); ESLint 10 is blocked by plugin peer ranges. Owner/TL decision. No change made.
- HD variant (hero outside Suspense, no `(shop)/loading.tsx`): -87 ms mobile home LCP in this run, loses the route skeleton on client navigation. Not applied.
- `SiteHeaderFallback` is still exported but unused; can be removed once nobody wraps the header again.
- Scripts: A07 measurement scripts stay in `qa-reports/tests/a07-*.cjs` and `lh5.mjs` (they depend on that folder's `node_modules`); not moved to `tests/perf/`.
