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
