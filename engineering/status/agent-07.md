# Agent 07 status (Frontend stabilization and performance) - DONE 2026-12-23 ~21:05 (font switch added)

Full write-up with numbers: `engineering/PERFORMANCE_REPORT.md`.

## Changes in the tree (uncommitted unless noted)
| File | Change |
|---|---|
| `src/components/shared/rating-stars.tsx` + `.rating-stars` in `src/app/globals.css` | one masked element per rating (committed by TL) |
| `src/components/shared/rating-stars.test.tsx` (new) | 4 regression tests |
| `src/components/layout/site-header.tsx` | header sync, not in Suspense; mobile menu gets category tree and support phone (`getSiteInfo()`) as promises; mega menu in its own Suspense; `SiteHeaderFallback` still exported, unused |
| `src/components/layout/mobile-navigation.tsx`, `mobile-navigation-sheet.tsx` | `categories` and `supportPhone` may be promises, read with `use()` inside Suspense; phone link markup unchanged (fallback = SITE_CONFIG value) |
| `src/components/layout/site-header.test.tsx`, `mobile-navigation-sheet.test.tsx` (new) | header sync / not in Suspense; sheet renders array, promise, phone promise, hides empty phone |
| `src/app/(shop)/layout.tsx` | no Suspense around `<SiteHeader/>` |
| `src/app/(shop)/not-found.tsx` (new), `src/components/shared/not-found-content.tsx` (new) | 404 body inside the shop layout |
| `src/app/not-found.tsx` (TL file, logged) | no Suspense around header; body = `<NotFoundContent/>` |
| `src/components/layout/main-navigation.tsx` | FS-007: bar-link click closes the mega menu; mouse-click focus no longer opens it (keyboard focus still does); route change closes it and cancels pending opens; hover re-opens only after pointer movement. No markup/class change |
| `src/components/layout/main-navigation.test.tsx` (new) | 5 tests (hover/Escape, click + no re-open until move, route change, keyboard focus opens, click focus does not) |
| `src/app/layout.tsx` | font Hind Siliguri -> Anek Bangla (variable wght, bengali+latin, swap, `--font-bn` unchanged) - TL decision on owner request |
| `src/app/globals.css` | `word-spacing: 0.07em` on every element (Anek Bangla's narrow space); comment updated |
| `backend/src/modules/mail/templates.ts` (A03, logged) | mail font stack names Anek Bangla first |
| `engineering/PERFORMANCE_REPORT.md` (new) | report (font section added) |
| `engineering/DECISION_LOG.md` (TL file, logged) | request A07 -> A08: category grid revealed >= 300 ms after first paint |

TL edits kept: header-actions aria-labels + `{" "}` before CountBadge (FS-001); account-shell guest redirect. A08 edits kept (newsletter text, flash sale window, footer business info, product card, mega menu, home showcase).

## Verification (final)
- Font switch (21:05): Vitest 25 files / 188 tests passed; tsc exit 0 (web and backend); eslint on A07 files clean. Dead-API build exit 0; `.next-a07` deleted; tsconfig.json unchanged. Font bytes 187.7 KB/8 files -> 198.8 KB/2 files; observed throttled LCP 2.98 -> 2.32 s; Lighthouse simulated LCP bimodal (2.71 / 4.06 s, median 3.95 vs 3.09 s); CLS 0. Screenshots before/after: scratchpad `qa/screenshots/font/`. No clipping, no overflow. BUG-043 marked resolved in qa-reports/BUG_REPORT.md.
- NOTE for TL/A08: dead-API builds since ~15:30 print "Unexpected cache miss after cache warming phase during prerendering" for ~30 routes (0 in the 15:00 build, 62 at 15:30, 76 now; exit code still 0). The only frame shown points at `api.listProducts()` in the catalog service (A08). Not caused by the font change (admin routes are affected too).
- FS-007 (16:50): Vitest 25 files / 186 tests, 185 passed; the 1 failure is `src/stores/production-stores.test.ts` FS-008 (A08's in-progress cart-store work, not A07). tsc exit 0; eslint on A07 files clean. Browser check on a demo snapshot build (Chrome 1440x900) passed; live demo not rebuilt. FS-007 marked FIXED-PENDING-RETEST in DEFECTS.md (A09 to retest).
- Vitest 20 files / 159 tests passed; `npx tsc --noEmit` exit 0; eslint on `src/components/layout src/components/shared src/app/(shop)/layout.tsx src/app/(shop)/not-found.tsx src/app/not-found.tsx` clean.
- Dead-API production build (`API_INTERNAL_URL=http://localhost:4999`, `NEXT_DIST_DIR=.next-a07`): exit 0 twice. `.next-a07` deleted; tsconfig.json restored to its pre-build bytes (build only changed line endings).
- 404: `/zzz`, `/product/x`, `/category/x` -> 404, one header/footer. Pages save 37-73 KB raw HTML (0.7-1.1 KB gz) each.
- Lighthouse (A = HEAD, H = current, HD = not applied): mobile home LCP 3682 -> 3273 ms, CLS 0.099 -> 0; desktop category CLS 0.055 -> 0; rest equal within noise. HD only -87 ms more on mobile home.
- scroll-matrix 36/36; axe 0 violations on 39 page/viewport combos; resp-sweep 307 checks 0 overflow; xbrowser same known harness failures + stale `bajarplus-orders` key in the journey step (A09 to update).

## Pending (owner / others)
- BUG-043: resolved by the Anek Bangla switch.
- BUG-001 Next 16.5.1 -> 16.5.3 / ESLint 10: owner/TL decision.
- HD variant (no `(shop)/loading.tsx`): not applied by instruction.
- A08: category grid streaming request (DECISION_LOG).
- A09: xbrowser journey step reads old localStorage key; retest FS-007.

## Processes
None running. Snapshot build dirs deleted. Port 3207 free.

## Motion pack (FEATURES_V2) - PAUSED 2026-12-23 on owner request (resume point)
Everything compiles: `npx tsc --noEmit` exit 0; eslint clean on all touched files. No servers running (my snapshot server on :3207 is stopped). Baseline build for the before/after measurement: scratchpad `snap/.next-M0`, built from the pre-motion source copy `src-M0`.

### Font-only deploy: hunks to separate (TL)
- `src/app/layout.tsx`: the motion pack made NO change. The whole diff against HEAD is the font switch (Anek_Bangla import and config).
- `src/app/globals.css` font hunks (deploy these): (1) the comment "Bengali-first (Anek Bangla via next/font)"; (2) in `@layer base`, the `*, ::before, ::after { word-spacing: 0.07em; }` block with its comment.
- `src/app/globals.css` motion hunks (do NOT deploy yet):
  (a) in `@theme inline`, the 3 lines `--color-festival*`;
  (b) in `:root`, the 4 `--festival-*` variables;
  (c) the 4 `html[data-festival="..."]` blocks after `:root`;
  (d) the final `@layer components { ... }` block at the end of the file ("Motion pack (A07)": festival ornament, `.kb-flyer`, `kb-bump`, heart burst, confetti, flip digit, `.kb-shimmer`, product-card hover lift, scroll reveal, view-transition CSS).

### Per effect
| Effect | State | Files |
|---|---|---|
| Helpers (prefersReducedMotion, flyToCart, bumpElement, useBumpOnIncrease, burstHeart, fireConfetti) | done | `src/components/shared/motion/motion.ts` (new) |
| Fly-to-cart | done, not yet checked in a browser | product-purchase-panel.tsx: `addToCart(event)` calls `flyToCart`; targets `[data-cart-target]` on header and tab-bar cart links |
| Cart and wishlist badge bounce | done, not yet checked in a browser | header-actions.tsx and mobile-tab-bar.tsx: refs, `data-count-badge`, `useBumpOnIncrease` |
| Wishlist heart burst | done, not yet checked in a browser | wishlist-button.tsx: `burstHeart(event.currentTarget)` |
| Confetti on order success | done, not yet checked in a browser | `motion/confetti-burst.tsx` (new, once per order per tab via sessionStorage); order-success.tsx inserts one line (A08 file, NOT yet logged in SHARED_EDITS) |
| Scroll reveal | done, not yet checked in a browser | globals.css; `(shop)/page.tsx` main class `kb-reveal-sections` (sections from the 3rd one on) |
| Page transitions | half-done: code in place, NOT verified | `(shop)/layout.tsx` wraps `#main-content` in `<ViewTransition name="kb-page" update="kb-page" default="none">`. Must check that streamed Suspense reveals on first load do not start view transitions (count `document.startViewTransition` calls), and the LCP/CLS impact. If either is bad, remove the wrapper. |
| Card hover lift | done, not yet checked in a browser | CSS on `[data-testid="product-card"]` and `.kb-lift` (no product-card.tsx edit) |
| Button press feedback | done | `ui/button.tsx`: `motion-safe:active:not-aria-[haspopup]:scale-[0.97]` |
| Skeleton shimmer | done, not yet checked in a browser | `ui/skeleton.tsx`: `animate-pulse` -> `kb-shimmer` |
| Flip countdown | done; 1 unit test failing | `src/components/shared/flip-countdown.tsx` (new). API not yet published in FEATURES_V2 "Changes" |
| Festival theme tokens | done, not yet checked in a browser | `motion/festival-theme.tsx` (new: `FestivalThemeAttribute`, `FESTIVAL_ATTRIBUTE = "data-festival"` on `<html>`); CSS tokens `bg-festival`, `bg-festival-soft`, `text-festival-contrast`. Attribute not yet published in FEATURES_V2 "Changes" |
| Tests | 28/29 pass | `motion/motion.test.tsx` (new), `flip-countdown.test.tsx` (new). Failing: the "ticks every second" test. After advancing fake timers by 1010 ms the digits show ০২০৩০২ instead of ০২০৩০৩ (two ticks). The likely cause is double scheduling, either from the first-tick alignment or from the effect running twice; look at the timer setup in FlipCountdown. |

### Exact next steps
1. Fix the FlipCountdown tick test (or the double scheduling). Then publish in FEATURES_V2.md "Changes": `FlipCountdown({ endsAt, onExpire?, label?, showDays?: boolean|"auto", size?: "sm"|"md"|"lg", tone?: "light"|"dark", className? })` from `@/components/shared/flip-countdown`, plus `data-festival` / `FestivalThemeAttribute` / the festival tokens.
2. Log shared edits in SHARED_EDITS: order-success.tsx (A08), product-purchase-panel.tsx, wishlist-button.tsx, mobile-tab-bar.tsx (all re-read before editing).
3. Build the motion variant from `src-M0` plus only the A07 motion files. Then: screenshots/short notes per effect; check view transitions (see "Page transitions"); Lighthouse mobile home M0 vs motion (5 runs x 2, interleaved); scroll-matrix and a11y rerun.
4. Full Vitest, tsc, eslint and the dead-API build (`.next-a07`, delete it afterwards, restore tsconfig.json byte-for-byte if it changed).

## Resume pass 2026-12-24 (A07)
- Countdown test fixed: the component was right (display = floor(remaining)); the test expected a tick that happens 1 s later. Vitest 28 files / 207 tests pass.
- ViewTransition wrapper REMOVED (measured, see SHARED_EDITS 09:40). Demo build, Playwright mobile 390x844, 7 runs, no throttling: home LCP median 256 ms with wrapper vs 184 ms without; categories 192 vs 144; CLS 0 in both. Wrapper also fired view transitions on first load. Dead `.kb-page` CSS removed.
- Browser checks (demo build, Playwright): fly-to-cart flyer present mid-flight in normal motion, none with prefers-reduced-motion; scroll-reveal sections fade in (opacity 0.77 mid-entry) and show at opacity 1 with reduced motion; no page errors. Screenshots: scratchpad `shots/fly-to-cart-midflight.png`, `shots/home-reveal.png`.
- 404 pages (/zzz, /product/x, /category/x): one header and one footer each.
- Production build, API_INTERNAL_URL=http://127.0.0.1:4999, Turbopack, in a snapshot of HEAD: exit 0, 0 "Unexpected cache miss" lines.
- NOT checked in a browser yet: confetti on order success, wishlist heart burst, badge bounce (my probe was inconclusive), festival tokens, flip countdown on a real deal (the today-deal section is another agent's untracked file), FEATURES_V2 "Changes" publish for FlipCountdown and data-festival.
- Tooling note: a webpack build of a snapshot does not run Tailwind (no postcss config; Tailwind runs via the turbopack loader in next.config.ts), so use Turbopack for visual checks. Junction node_modules needs `turbopack.root` set to "C:/" in the snapshot only.
