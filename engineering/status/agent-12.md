# Agent 12 - Storefront conversion and shell (Features v2 #1-#8)

Started 2026-12-23. Plan: engineering/FEATURES_V2.md.

## PAUSED 2026-12-23 (owner stop request via TL). Resume point below.

State: only NEW files of my own were written. No shared/other-agent file was edited yet, so nothing is mounted and the
storefront behaves exactly as before. No SHARED_EDITS / DECISION_LOG lines added. No servers or processes started.
`tsc --noEmit` shows no errors in my files; eslint on my files clean. No tests written yet.

### Files created (all new, owned by A12)
- `src/lib/api/features-a12.ts` - FeatureSettings type, defaults (demo coupon BAJAR10; production welcome offer OFF unless
  the API returns a `welcomeOffer` object), `mapFeatureSettings` (https-only URLs, WhatsApp digits, day ranges, theme),
  `fetchFeatureSettings()` (browser `GET /content/site`, never throws). Chat in demo only from `NEXT_PUBLIC_CHAT_*` env.
- `src/components/conversion/use-feature-settings.ts` - one shared read per page load (useSyncExternalStore), `ready` flag.
- `src/lib/conversion/free-delivery.ts` - `freeDeliveryProgress(subtotal, threshold)` (subtotal before discount, as the API).
- `src/lib/conversion/welcome-offer.ts` - excluded paths, 7-day cap, guests only, localStorage key `kroybela-welcome-offer`.
- `src/lib/conversion/chat.ts` - channel links (Messenger/WhatsApp wa.me with greeting/tel), pages where chat is hidden.
- `src/lib/conversion/delivery-estimate.ts` - 64 districts by division, inside Dhaka = Dhaka district, Bengali date range (Asia/Dhaka), saved district.
- `src/lib/conversion/voice-search.ts` - Web Speech detection, bn-BD, error-code -> Bengali message, transcript cleanup.
- `src/lib/conversion/festival.ts` - per-theme greeting, pennant colours, accent, motif.
- `src/components/conversion/free-delivery-progress.tsx` - progress bar UI (done, not mounted).
- `src/components/conversion/bottom-bar-store.ts` - zustand flag `buyBarVisible` for the chat offset.
- `src/components/conversion/sticky-buy-bar.tsx` - sticky bar UI (done, not mounted). NOTE: it currently calls
  `setBuyBarVisible(visible && !isDesktop)`; intended change: `setBuyBarVisible(visible)` with deps `[visible, setBuyBarVisible]`
  so the chat button also moves up on desktop.
- `src/components/conversion/delivery-estimate.tsx` - district picker `<li>` (done, not mounted).
- `src/components/conversion/voice-search-button.tsx` - mic button + listening/error bubble (done, not mounted).

### Per feature
| # | Feature | State |
|---|---|---|
| 1 | Free-delivery bar | half-done: logic + component done; NOT mounted |
| 2 | Welcome popup | half-done: rules done; popup component + idle lazy loader NOT written |
| 3 | Floating chat | half-done: link logic done; `floating-chat.tsx` NOT written (draft design: single FAB or speed-dial; offset above tab bar / buy bar; Esc + outside click close) |
| 4 | Mobile bottom nav | not started (plan: in A07's `mobile-tab-bar.tsx` replace the Wishlist tab with a Search tab that focuses the visible header search input, export `MOBILE_TAB_BAR_HIDDEN_ON`; wishlist stays in the mobile menu sheet) |
| 5 | Sticky buy bar | half-done: component done; NOT mounted |
| 6 | Voice search | half-done: component done; NOT mounted |
| 7 | Delivery estimate | half-done: component done; NOT mounted |
| 8 | Festival theme | half-done: config only; decoration component (top bunting, snow for winter, `html[data-festival]`) NOT written; DECISION_LOG request to A07 for tokens NOT sent |

### Exact next steps
1. Fix the sticky-bar store call (see note above). Write `floating-chat.tsx`, `welcome-offer-popup.tsx` (ui/dialog, copy button,
   loaded via next/dynamic after requestIdleCallback + delay), `festival-decor.tsx`, and `storefront-extras.tsx` (mounts popup, chat, festival).
2. Shared edits (re-read first, minimal, log each in SHARED_EDITS.md):
   - `src/app/(shop)/layout.tsx` (A07): mount `<StorefrontExtras />` (1 import + 1 line).
   - `src/components/cart/cart-summary.tsx` (A08): replace the `freeDeliveryRemaining` `<p>` with `<FreeDeliveryProgress subtotal={totals.subtotal} className="mt-3" />`.
   - `src/components/product/product-purchase-panel.tsx` (A07, A13 also editing): main buttons visible on all sizes with a ref
     (`hidden md:grid` -> `grid grid-cols-2`), replace the always-on phone bar with `<StickyBuyBar ...>`, replace the delivery `<li>` with `<DeliveryEstimate />`.
   - `src/components/layout/search-bar.tsx` (A07): `<VoiceSearchButton onInterim={(t) => { setQuery(t); setOpen(false); }} onFinal={(t) => { setQuery(t); search(t); }} />` before the submit button.
   - `src/components/layout/mobile-tab-bar.tsx` (A07): #4 as above.
   - DECISION_LOG Requests: A07 festival tokens under `html[data-festival=...]`.
3. Vitest for each lib file + components; Playwright `e2e/customer/features-v2-a12.spec.ts` (dev server port 3112, demo mode).
4. typecheck, vitest, eslint; screenshots desktop + 360/414 px.

## RESUMED 2026-12-24 (Agent 12, second session)

Done and verified:
- #1 free-delivery bar mounted in cart-summary.tsx (FreeDeliveryProgress).
- #2 welcome popup: `welcome-offer-popup.tsx`, loaded lazily after idle by `storefront-extras.tsx`; guests only, 7-day cap, copy button. Browser: shows after ~7 s on home, dismisses, localStorage marked.
- #3 floating chat: `floating-chat.tsx` (1 channel = direct link, several = menu; Esc/outside click close; hidden on checkout/auth; lifts above tab bar and sticky bar). Browser: menu with Messenger, WhatsApp (wa.me with encoded greeting), call.
- #4 bottom nav: wishlist tab replaced by Search tab (`mobile-tab-bar.tsx`, exports `MOBILE_TAB_BAR_HIDDEN_ON`). Browser mobile home screenshot shows it.
- #5 sticky buy bar mounted in product-purchase-panel.tsx; main buttons now on all sizes. Browser: appears on mobile after the buttons scroll away.
- #6 voice button in search-bar.tsx (hidden where Web Speech is missing). Visible in the Chromium pane.
- #7 DeliveryEstimate replaces the static delivery line. Browser: "ঢাকার ভেতরে ১–২ দিন".
- #8 festival: `festival-decor.tsx` (bunting, winter snow) uses A07's `FestivalThemeAttribute`. Unit tests only; demo mode always gives "none", so not visible in browser.

Verification: tsc clean; eslint clean on touched files; Vitest full suite 36 files / 273 tests pass (new: conversion.test.ts, features-a12.test.ts, conversion-components.test.tsx).

Not done: #8 visual check (needs a production-style setting); Playwright spec `e2e/customer/features-v2-a12.spec.ts` not written; wishlist now reachable on mobile only via Account pages (not from the mobile menu sheet).

Notes: Turbopack dev with NEXT_DIST_DIR failed for a while (junction/path issue), worked on retry with `.next-a12`. Dev server on 3112 stopped; `.next-a12` removed. tsconfig lines added by that dev run removed (A06/A08 lines left as they are).

Cross-agent: `src/lib/cart` computes its own free-delivery remaining with a hard-coded threshold; the bar now uses the owner setting, so the two can disagree (A08 to align with `FeatureSettings.freeDeliveryThreshold`).
