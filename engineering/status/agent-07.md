# Agent 07 status (Frontend stabilization and performance) - DONE 2026-12-23 ~16:25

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
| `engineering/PERFORMANCE_REPORT.md` (new) | report |
| `engineering/DECISION_LOG.md` (TL file, logged) | request A07 -> A08: category grid revealed >= 300 ms after first paint |

TL edits kept: header-actions aria-labels + `{" "}` before CountBadge (FS-001); account-shell guest redirect. A08 edits kept (newsletter text, flash sale window, footer business info, product card, mega menu, home showcase).

## Verification (final)
- FS-007 (16:50): Vitest 25 files / 186 tests, 185 passed; the 1 failure is `src/stores/production-stores.test.ts` FS-008 (A08's in-progress cart-store work, not A07). tsc exit 0; eslint on A07 files clean. Browser check on a demo snapshot build (Chrome 1440x900) passed; live demo not rebuilt. FS-007 marked FIXED-PENDING-RETEST in DEFECTS.md (A09 to retest).
- Vitest 20 files / 159 tests passed; `npx tsc --noEmit` exit 0; eslint on `src/components/layout src/components/shared src/app/(shop)/layout.tsx src/app/(shop)/not-found.tsx src/app/not-found.tsx` clean.
- Dead-API production build (`API_INTERNAL_URL=http://localhost:4999`, `NEXT_DIST_DIR=.next-a07`): exit 0 twice. `.next-a07` deleted; tsconfig.json restored to its pre-build bytes (build only changed line endings).
- 404: `/zzz`, `/product/x`, `/category/x` -> 404, one header/footer. Pages save 37-73 KB raw HTML (0.7-1.1 KB gz) each.
- Lighthouse (A = HEAD, H = current, HD = not applied): mobile home LCP 3682 -> 3273 ms, CLS 0.099 -> 0; desktop category CLS 0.055 -> 0; rest equal within noise. HD only -87 ms more on mobile home.
- scroll-matrix 36/36; axe 0 violations on 39 page/viewport combos; resp-sweep 307 checks 0 overflow; xbrowser same known harness failures + stale `bajarplus-orders` key in the journey step (A09 to update).

## Pending (owner / others)
- BUG-043 font weights (800 synthetic; removing weights changes visible text): owner approval.
- BUG-001 Next 16.5.1 -> 16.5.3 / ESLint 10: owner/TL decision.
- HD variant (no `(shop)/loading.tsx`): not applied by instruction.
- A08: category grid streaming request (DECISION_LOG).
- A09: xbrowser journey step reads old localStorage key; retest FS-007.

## Processes
None running. Snapshot build dirs deleted. Port 3207 free.
