# Agent 13 — Product discovery (Features v2 #9–#14)

Log (newest last).

- 2026-12-23 | Read FEATURES_V2, frontend-adapter contract, integration report, ownership, shared edits. A14 endpoints (`/products/:slug/bought-together`, `/deals/today`) and A07 flip countdown do not exist yet: building against the contract with graceful empty states.

## PAUSED 2026-12-23 (owner stop request). Resume point

No servers or processes were started. Nothing was committed. `tsc --noEmit` shows no errors in the files below.

Files touched:
- NEW: `src/lib/api/features-a13.ts` (getBoughtTogether, getTodayDeal, mapBoughtTogether, mapTodayDeal; 404 -> empty), `src/lib/api/features-a13.actions.ts` ("use server": loadProductsBySlugs, loadQuickViewProduct), `src/lib/discovery.ts` (pure helpers: pushRecent/cleanSlugList (max 12), bundleLine/bundleTotals, stepIndex, swipeDirection, clampPan, countdownParts)
- NEW: `src/components/discovery/{recently-viewed,gallery-viewer,quick-view-button,quick-view-dialog,bought-together,bought-together-bundle,deal-countdown}.tsx`
- SHARED EDITS (still to log in SHARED_EDITS.md): `src/stores/recently-viewed-store.ts` (A08: max 12 via pushRecent, `clear()`, validating merge); `src/components/product/product-card.tsx` (+import, +1 line `<QuickViewButton>` under the wishlist heart); `src/components/product/product-gallery.tsx` (A07: rewritten for #12, now uses the discovery/gallery-viewer). `src/components/product/product-lightbox.tsx` is now unused: delete it.

Status per feature:
- #9 recently viewed: HALF. Store and component done. Next: in `src/app/(shop)/product/[slug]/page.tsx` replace `RecentlyViewedSection`/`RecentlyViewedProducts` with `<RecentlyViewed excludeSlug={product.slug} />` (this drops the getAllProducts payload), mount `<div className="container-page"><RecentlyViewed /></div>` on the home page (`src/app/(shop)/page.tsx`, A07), and make `src/components/product/recently-viewed-products.tsx` a re-export or delete it.
- #10 bought together: HALF. Server and client components done. Next: mount `<Suspense fallback={null}><BoughtTogether product={product} /></Suspense>` on the product page after the gallery/panel grid.
- #11 quick view: DONE in code (card button and lazy dialog). Not tested in the browser.
- #12 gallery: DONE in code (scroll-snap swipe, hover zoom, arrows, thumbnails, fullscreen viewer with pinch, double-tap, keys and ESC). Not tested in the browser.
- #13 gift finder: NOT STARTED. Plan: `src/lib/gift-finder.ts` (steps কার জন্য / বাজেট / উপলক্ষ / পছন্দ -> category slugs + price range, parse/serialize URL params), page `src/app/(shop)/gift-finder/page.tsx` (searchParams inside Suspense, filter getAllProducts), client quiz, home teaser, and a menu link (`src/config/navigation.ts` UTILITY_LINKS + desktop `main-navigation.tsx`).
- #14 today's deal: HALF. DealCountdown done (works inside FlashSaleGate through useFlashSaleEnded). Next: write `src/components/discovery/today-deal-section.tsx` (server: getTodayDeal -> FlashSaleGate + panel with deal price, struck regular price, saving, stockLeft only when not null, countdown, CTA to the product page), then mount it on home inside Suspense before FlashSaleSection. Swap in A07's flip countdown when it exists.
- Then: Vitest for lib/discovery, features-a13 mappers, store and components; e2e/customer/features-v2-a13.spec.ts (dev on 3113, demo); eslint; SHARED_EDITS lines; screenshots.
- Blocked on A14: `GET /products/:slug/bought-together`, `GET /deals/today` (both hide gracefully until they exist). Request for A08: add a `deals` tag to the revalidate allow-list (optional, the deal is cached for minutes).

## 2026-12-24 resume (Agent 13)

Status per feature (verified in the browser on a dev server at port 3113, demo mode, then stopped):
- #9 recently viewed: DONE. Product page and home mount it; list is local (localStorage, max 12), prices come fresh from the catalogue. Checked in browser (puma recorded, shown on amazon page and home).
- #10 bought together: DONE in demo (same-category "এর সাথে নিতে পারেন" fallback, labelled as suggestions). Bundle layout fixed (totals box no longer squeezes the list). Checked in browser: tick/untick updates total. The real "প্রায়ই একসাথে কেনা হয়" view waits for `GET /products/:slug/bought-together` (A14); until then the API path returns empty.
- #11 quick view: DONE. Card button opens the lazy dialog, ESC closes. Checked in browser (iPhone X).
- #12 gallery: DONE. Main image opens fullscreen viewer (2/3 via ArrowRight, ESC closes). Checked in browser. Pinch/double-tap not exercised on a touch device.
- #13 gift finder: DONE. `/gift-finder` with URL-only quiz (who, budget, occasion, interest), results = real in-stock catalogue products. Menu link added. Checked in browser (results 49 items / 24 shown; empty state). Occasion changes wording only, recipient changes order only when no interest group is chosen (stated on the page).
- #14 today's deal: CODE DONE, NOT VERIFIED IN BROWSER. `TodayDealSection` renders from `getTodayDeal()` (A14 `/deals/today`, absent now, so hidden). Uses A07's FlipCountdown via `DealCountdown` and hides at expiry or when stockLeft = 0. Covered by Vitest with a mocked API.

Tests (Vitest, all green): `src/lib/discovery.test.ts`, `src/lib/gift-finder.test.ts`, `src/components/gift-finder/gift-finder-panel.test.tsx`, `src/components/discovery/today-deal-section.test.tsx`.
Typecheck: `tsc --noEmit` exit 0 (whole project at the time of the run). ESLint on A13 files: exit 0.

Not done:
- Vitest for quick-view dialog, gallery viewer, recently-viewed component, bought-together bundle, recently-viewed store.
- e2e spec `e2e/customer/features-v2-a13.spec.ts`.
- Browser check of #14 with a real deal (needs A14 endpoint).

Environment note: in this worktree `next dev` needed `turbopack.root` (node_modules junction outside the project). Used a temporary edit to `next.config.ts`, reverted it; `git diff next.config.ts` is empty. Dev server on 3113 stopped.

Files touched this session: src/app/(shop)/product/[slug]/page.tsx, src/app/(shop)/page.tsx, src/components/discovery/{bought-together-bundle,gallery-viewer,deal-countdown,today-deal-section}.tsx (+ test), src/components/gift-finder/gift-finder-panel.tsx (+ test), src/lib/gift-finder.ts (+ test), src/lib/discovery.test.ts, src/app/(shop)/gift-finder/page.tsx, src/config/navigation.ts (1 line), engineering/SHARED_EDITS.md (A13 lines appended).
Deleted: src/components/product/product-lightbox.tsx, src/components/product/recently-viewed-products.tsx.
Nothing committed, pushed or switched.
