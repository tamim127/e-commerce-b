# Agent 08 status (Frontend/Backend integration)

Updated: 2026-12-23 15:30 (resumed pass done; my API/Next servers stopped, .next-a08 deleted, tsconfig restored, kb_a08 kept)

## Done (evidence)
- Root `npx tsc --noEmit`: clean for my files. `npx eslint` on owned paths: clean. `npx vitest run`: 16 files / 138 tests pass (95 original + 43 new colocated).
- Production build `NEXT_DIST_DIR=.next-a08 NEXT_PUBLIC_APP_MODE=production API_INTERNAL_URL=http://localhost:4108 next build`: passes (93 pages) against the real API on kb_a08 (migrated + seed + seed-dev).
- Verified against the real API through the Next rewrite (curl + browser pane on :3208): catalogue SSR (product/category/search/sitemap), product 404 via `/products/slugs`, suggestions, `POST /api/revalidate` (401 wrong secret, 200 valid incl. `category:<slug>`, 400 unknown tag), register/login/me/logout, CSRF 403 for foreign Origin, addresses, cart add/quantity/remove/coupon error (COUPON_INVALID shown in form), checkout quote, `POST /orders` idempotency (same key -> same order), sandbox `redirectUrl` followed by the browser, payment status PAID read from `GET /orders/:n/payment-status`, guest order read with `x-order-token` (404 without), wishlist sync, reviews list + eligibility, account dashboard/orders from API, no auth data in localStorage.

## Files (A08)
- New: `src/lib/api/{dto,mappers,catalog,storefront,form-errors,revalidate,cart-view}.ts` (+ tests `mappers/client/revalidate.test.ts`), `src/app/api/revalidate/route.ts`, `src/services/{checkout,content}.service.ts` (+ `checkout.service.test.ts`, `backend.service.test.ts`), `src/stores/session-events.ts`, `src/stores/production-stores.test.ts`, `src/hooks/{use-auth-ready,use-orders}.ts`, `src/components/auth/{password-schema.ts,reset-password-form.tsx,verify-email-status.tsx}`, `src/components/account/account-security.tsx`, `src/components/reviews/review-form.tsx`, `src/components/contact/newsletter-confirm.tsx`, pages `(shop)/reset-password`, `(shop)/verify-email`, `(shop)/newsletter/confirm`.
- Changed: `src/lib/api/client.ts` (apiFetch signature unchanged), `src/types/{index,api}.ts`, `src/services/{catalog,backend,promotions}.service.ts`, `src/stores/{auth,cart,wishlist}-store.ts`, `src/proxy.ts`, `src/app/{robots,sitemap}.ts`, `src/app/api/{product-slugs,search/suggestions}/route.ts`, components in auth/account/cart/checkout/contact, pages product/category/contact/about/account-profile.
- Shared edit: `src/lib/orders.ts` (+`returned` label, logged). TL edited `src/lib/api/catalog.ts` (deferToRequestTime) - keep that pattern.

## Resume pass 2026-12-23 (done)
- Docs written: engineering/FRONTEND_INTEGRATION_REPORT.md, engineering/contracts/frontend-adapter.md.
- /newsletter/confirm?token= page already existed (verified against communication.service confirm URL).
- A07 list: newsletter toast text; FlashSaleSection -> getFlashSaleWindow() (API errors hide the section); footer socials/contact via getSiteInfo() (new src/components/contact/footer-business-info.tsx, Suspense with config fallback); product card category name from API (Product.categoryName); mega menu + home showcase use getAllCategories(). Not done: header mobile sheet phone (client component, needs A07 plumbing).
- FS-101/D14: apiFetch forwardedFor option (server only, unchanged XFF, strips other IP headers), src/lib/api/request-context.ts incomingRequestHeaders(), admin session forwards it. Explicit opt-in, not automatic headers() in apiFetch (use cache / prerender), see report.
- Cookie report: ruled out as a defect; cookies are per host not per port, parallel localhost apps in one browser clear/replace kb_session; kb_cart clear on login is by design. Details in report.
- Verified: typecheck clean; eslint clean on changed files; Vitest 20 files / 153 tests pass; production-mode home against kb_a08 (4 hero slides, API category UUIDs in mega menu).

- FS-101 part 2 / D15: apiFetch internalCaller option (X-Internal-Caller from server-only INTERNAL_API_SECRET; not with forwardedFor; caller-supplied header stripped; never from browser); used on cached catalogue GETs in catalog.ts (9) and proxy.ts (2); not on /content/site. INTERNAL_API_SECRET= (empty) added to root .env.example (A10 file, logged). Tests: 4 new (server) + 1 (browser).

- Checkout result page (Agent 11 defect, KB-261223-CZQ2SS): heading/summary/icon now follow the server order + payment status (new src/components/checkout/order-outcome.ts: paid / waiting (pending, authorized, not read yet) / failed / payment cancelled / order cancelled / refunded; COD + demo keep "আপনার অর্ডার গ্রহণ করা হয়েছে"). "আবার পেমেন্ট করুন" (POST /payments/initiate, follows redirectUrl) when payment failed/cancelled and the order is still pending payment. Guest without the sessionStorage order token (provider returned to another origin/tab) gets a track-order hint with the order number (prefilled via /track-order?order=) instead of "not found". Page title now "অর্ডারের অবস্থা". Tests: order-outcome.test.ts (8), order-success.test.tsx (3). Not rebuilt/redeployed (Agent 11 redeploys).

- Agent 09 QA defects fixed (pending retest, DEFECTS.md updated): FS-008 cart sync race (cart-store: queued/coalesced sync, hydration wait, push cached lines once with set-quantity), FS-004 wishlist removal before session known (session-events markSessionResolved/isSessionResolved, auth-store calls it, wishlist pending intents applied on sign-in), FS-006 single h1 for guest account shell. Tests +6 (production-stores 5, account-shell 1). Verified: typecheck 0, eslint clean, Vitest 25 files / 186 tests.

- FS-008 re-open (lost line, 1/24 Firefox): persisted add journal (cart-store pendingAdds, written before the POST, replayed by syncs with set-quantity semantics until confirmed). Tests +2. typecheck 0, eslint clean, Vitest 25 files / 188 tests. A09 regressions spec on firefox + chromium-desktop, repeat-each 6: 48/48 pass (FS-008 12/12).

- Demo photos everywhere (owner request): 10 products + 16 categories get Pexels photos (backend/prisma/demo-photos.ts DEMO_PHOTOS + new DEMO_CATEGORY_PHOTOS; seed-dev uses it for categories.image_url); next.config.ts remotePatterns + CSP img-src allow images.pexels.com (admin previews are unoptimized); categories page + home featured categories use object-cover for photos (object-contain+padding kept for local SVG icons). Seed-dev twice on kb_test_a08photos (dropped after): 24/24 products with photos (60 images, 0 local), 16/16 categories with photos, second run idempotent. Hero: already shows product photos; campaign banners support an image but the storefront renders no banner component yet (getCampaignBanners unused) - proposal only, not wired. typecheck 0, Vitest 188/188.

## Pending / Next (exact)
1. Finish browser check of the success page after a sandbox payment (order KB-261223-9X5KKD on kb_a08 is PENDING; the sandbox form POST failed, see defects).
2. (done) Docs written.
3. Track-order browser check after A05 limiter fix; SSLCommerz sandbox: checkout already follows `redirectUrl` and reads status only from the API, re-verify when A05 enables it.
4. Optional: pass the A04 product `category.name` to cards (A07), home sections from `/content/home`.
How to resume: backend build `cd backend && npx nest build -p <relative path to scratch tsconfig with outDir>` (needs `{"type":"commonjs"}` package.json in outDir and NODE_PATH=backend/node_modules), env PORT=4108 DATABASE_URL=.../kb_a08 WEB_ORIGIN/APP_URL=http://localhost:3208 PAYMENT_SANDBOX_ENABLED=true; Next: env above + `node node_modules/next/dist/bin/next start -p 3208`. After any `next build` remove the `.next-a08` lines it adds to tsconfig.json.

## Defects found in others' areas
- A01/A05: API helmet sends `Referrer-Policy: no-referrer`; Chrome then sends `Origin: null` on the sandbox page's HTML form POST -> A03 CSRF guard 403 ORIGIN_MISMATCH. The sandbox (and any API-served HTML form) needs `Referrer-Policy: same-origin` or `strict-origin-when-cross-origin`.
- A05 (snapshot built 2026-12-23 ~11:00): `FixedWindowLimiter` constructor mismatch (tsc error in orders.controller.ts) -> `POST /orders/track` 500 "this.now is not a function".
- A07: `newsletter-form.tsx` says "subscription successful" in production, but the API answers pending_confirmation (double opt-in): copy should say a confirmation email was sent. FlashSaleSection should use `getFlashSaleWindow()`; footer/header business info `getSiteInfo()`; product-card/mega-menu/home-showcase use static `CATEGORIES` (API ids differ).

## Blockers
- none of my own.

## Demo photos for the live DB (2026-12-23, for Agent 11; images only, no re-seed)
Source: Pexels (free commercial use, no attribution). All URLs checked 200 image/jpeg and viewed. Also in backend/prisma/demo-photos.ts (DEMO_PHOTOS / DEMO_CATEGORY_PHOTOS). Apply: product_images for each product slug = these URLs in order (position 0..n, alt = product name), categories.image_url = the category URL; then POST /api/revalidate with tags ["catalog"].

Products (10; the other 14 keep their DummyJSON photos):
- hd-wall-clock:
  - https://images.pexels.com/photos/19801745/pexels-photo-19801745.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/6616845/pexels-photo-6616845.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/2182727/pexels-photo-2182727.jpeg?auto=compress&cs=tinysrgb&w=1200
- el-keyboard:
  - https://images.pexels.com/photos/5944189/pexels-photo-5944189.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/40492658/pexels-photo-40492658.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/7915211/pexels-photo-7915211.jpeg?auto=compress&cs=tinysrgb&w=1200
- hl-towel-set:
  - https://images.pexels.com/photos/4210372/pexels-photo-4210372.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/5833316/pexels-photo-5833316.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/6127437/pexels-photo-6127437.jpeg?auto=compress&cs=tinysrgb&w=1200
- sp-yoga-mat:
  - https://images.pexels.com/photos/6193815/pexels-photo-6193815.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/8437013/pexels-photo-8437013.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/6740756/pexels-photo-6740756.jpeg?auto=compress&cs=tinysrgb&w=1200
- sp-water-bottle:
  - https://images.pexels.com/photos/41592202/pexels-photo-41592202.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/7879832/pexels-photo-7879832.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/1188649/pexels-photo-1188649.jpeg?auto=compress&cs=tinysrgb&w=1200
- bk-notebook-set:
  - https://images.pexels.com/photos/7054755/pexels-photo-7054755.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/7718817/pexels-photo-7718817.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/14270284/pexels-photo-14270284.jpeg?auto=compress&cs=tinysrgb&w=1200
- bk-novel:
  - https://images.pexels.com/photos/12596070/pexels-photo-12596070.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/11911071/pexels-photo-11911071.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/6963779/pexels-photo-6963779.jpeg?auto=compress&cs=tinysrgb&w=1200
- bb-romper:
  - https://images.pexels.com/photos/18649614/pexels-photo-18649614.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/28259746/pexels-photo-28259746.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/30435354/pexels-photo-30435354.jpeg?auto=compress&cs=tinysrgb&w=1200
- gf-gift-box:
  - https://images.pexels.com/photos/842876/pexels-photo-842876.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/9303380/pexels-photo-9303380.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/264771/pexels-photo-264771.jpeg?auto=compress&cs=tinysrgb&w=1200
- ban-wallet:
  - https://images.pexels.com/photos/15763948/pexels-photo-15763948.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/33277784/pexels-photo-33277784.jpeg?auto=compress&cs=tinysrgb&w=1200
  - https://images.pexels.com/photos/915917/pexels-photo-915917.jpeg?auto=compress&cs=tinysrgb&w=1200

Categories (16):
- fashion: https://images.pexels.com/photos/5424922/pexels-photo-5424922.jpeg?auto=compress&cs=tinysrgb&w=1200
- electronics: https://images.pexels.com/photos/8166630/pexels-photo-8166630.jpeg?auto=compress&cs=tinysrgb&w=1200
- home-living: https://images.pexels.com/photos/7546551/pexels-photo-7546551.jpeg?auto=compress&cs=tinysrgb&w=1200
- home-decor: https://images.pexels.com/photos/5598427/pexels-photo-5598427.jpeg?auto=compress&cs=tinysrgb&w=1200
- kitchen: https://images.pexels.com/photos/39557101/pexels-photo-39557101.jpeg?auto=compress&cs=tinysrgb&w=1200
- beauty: https://images.pexels.com/photos/3785147/pexels-photo-3785147.jpeg?auto=compress&cs=tinysrgb&w=1200
- grocery: https://images.pexels.com/photos/2255924/pexels-photo-2255924.jpeg?auto=compress&cs=tinysrgb&w=1200
- sports: https://images.pexels.com/photos/4959805/pexels-photo-4959805.jpeg?auto=compress&cs=tinysrgb&w=1200
- books: https://images.pexels.com/photos/9572701/pexels-photo-9572701.jpeg?auto=compress&cs=tinysrgb&w=1200
- baby-kids: https://images.pexels.com/photos/8923982/pexels-photo-8923982.jpeg?auto=compress&cs=tinysrgb&w=1200
- gifts: https://images.pexels.com/photos/1303080/pexels-photo-1303080.jpeg?auto=compress&cs=tinysrgb&w=1200
- men-clothing: https://images.pexels.com/photos/34334481/pexels-photo-34334481.jpeg?auto=compress&cs=tinysrgb&w=1200
- women-clothing: https://images.pexels.com/photos/4947543/pexels-photo-4947543.jpeg?auto=compress&cs=tinysrgb&w=1200
- footwear: https://images.pexels.com/photos/1456731/pexels-photo-1456731.jpeg?auto=compress&cs=tinysrgb&w=1200
- mobile-accessories: https://images.pexels.com/photos/4195335/pexels-photo-4195335.jpeg?auto=compress&cs=tinysrgb&w=1200
- computer-accessories: https://images.pexels.com/photos/13325939/pexels-photo-13325939.jpeg?auto=compress&cs=tinysrgb&w=1200

## Features v2 (PAUSED 2026-12-23 on owner request) — resume point
State: every touched file compiles (typecheck 0, eslint clean on them). No servers running; .next-a08 deleted; tsconfig.json unchanged. Vitest not re-run after the v2 edits (run it first on resume).
- Cache-miss investigation: DONE (fix in place, not yet covered by a unit test). Cause: deferToRequestTime returned a placeholder with cacheLife("seconds"); Next 16.5.1 omits such short-lived entries from the resume data cache when they come from the shared cache handler -> "Unexpected cache miss after cache warming phase" (reproduced: 4-69 per dead-API build). Fix in src/lib/api/catalog.ts: cached reads (`*Cached`) now rethrow via failRead (failures never cached); exported wrappers use readOrDefer -> `await connection()` during build = dynamic hole (connection errors outside a render, e.g. generateStaticParams, are swallowed and the original error rethrown). Dead-API build after fix: 0 cache-miss warnings, exit 0. Remaining noise: Next prints two "⨯ TypeError: fetch failed" lines while collecting page data (generateStaticParams catches them).
- getSiteInfo extension: DONE in code, no tests yet. dto.ts SiteContentDto + mappers.ts (SiteFeatures, mapSiteFeatures, FESTIVAL_THEMES, DEFAULT_DELIVERY_ESTIMATES; absent fields = feature off; welcomeOffer enabled only with a coupon code; chat messenger https only, WhatsApp digits >= 10) + content.service.ts (demo = contract defaults incl. WELCOME10). Next: mappers tests for mapSiteFeatures.
- API layer: DONE src/lib/api/features-a08.ts (couponWalletApi.list/best, stockAlertsApi.create/list/remove, orderActionsApi.cancel(orderNumber, reason, token?), invoiceApi.get; 404/405/501 -> null = "not available yet"). No tests yet. Backend status when paused: only POST /me/orders/:n/cancel (auth only, no X-Order-Token) exists; /me/coupons, /cart/coupons/best, stock-alerts, invoice not yet in the API.
- #18 helpers: src/lib/bangla-words.ts DONE (amountInBanglaWords, no tests yet). src/lib/qr.ts DONE in code (byte mode, level M, v1-10, mask selection) but NOT VERIFIED: verification was in progress against api.qrserver.com reference PNGs (scratchpad .../qr/t1-4.txt, q1-4.png; compare script idea: read reference module grid + its format-bit mask, compare encodeQr(text, mask) module by module). Do not use qr.ts until that passes; then write qr.test.ts with the reference matrix of one string, and tell A06 to reuse src/lib/qr.ts (no dependency).
- #15 coupon wallet UI (/account/coupons, best coupon auto-apply at checkout): NOT STARTED.
- #16 back-in-stock UI (purchase panel button + guest email, /account/stock-alerts): NOT STARTED.
- #17 cancel UI: NOT STARTED (existing account CancelOrderButton is the old one-click confirm; replace with a dialog + reason using orderActionsApi.cancel; add to guest view in src/components/checkout/order-success.tsx when order.canCancel).
- #18 invoice UI (/account/orders/[id]/invoice + guest page with token, print CSS, amount in words, tracking QR): NOT STARTED.
Files touched in v2: src/lib/api/catalog.ts, src/lib/api/dto.ts, src/lib/api/mappers.ts, src/services/content.service.ts, src/lib/api/features-a08.ts (new), src/lib/bangla-words.ts (new), src/lib/qr.ts (new). Not yet logged in SHARED_EDITS (all in A08 area except src/lib/*.ts new files).
Next steps on resume: 1) npx vitest run; 2) finish qr.ts verification + tests; 3) tests for mapSiteFeatures, features-a08 mappers, bangla-words; 4) build #17, #15, #16, #18 UI in that order; 5) typecheck/eslint/vitest; dead-API build to recheck 0 cache-miss warnings.

## Features v2 resume pass (2026-12-24)
Done and verified:
- QR encoder (#18) verified: `src/lib/qr.ts` matches an independent reference encoder (qrcode-generator, fed UTF-8 bytes; its own default byte mode is Latin-1 only) for 3 strings under the same mask. Auto mask choice can differ from the reference (both valid). Regression test `src/lib/qr.test.ts` (reference SHA-256 of the module matrices). Tell A06: reuse `src/lib/qr.ts` (no dependency).
- Tests: `src/lib/bangla-words.test.ts`, `src/lib/api/site-features.test.ts` (mapSiteFeatures), `src/lib/api/features-a08.test.ts` (wallet, stock alert, invoice mapping, isMissingEndpoint), `src/components/account/cancel-order-dialog.test.tsx` (3).
- #17 cancel UI: `src/components/account/cancel-order-dialog.tsx` (reason, confirm step, `orderActionsApi.cancel`), used by account order page and guest success page (`order-success.tsx`, `replaceOrder`). Old one-click cancel removed.
- #18 invoice: `src/app/invoice/page.tsx` (+ `instant = false`), `src/components/invoice/invoice-document.tsx`. Invoice API shape is InvoiceView (lines, totals, payment labels), mapped by `mapInvoice`. Linked from account order and success page.
- #15 coupon wallet: `src/app/(shop)/account/coupons/page.tsx`, `src/components/account/coupon-wallet.tsx`; best coupon auto-apply in `src/components/cart/coupon-form.tsx` (`kb_coupon_auto_off` when removed in this tab). Verified in browser as guest: cart auto-applied GIFT200, remove sticks after reload.
- #16 back in stock: `src/components/product/back-in-stock-alert.tsx` (in `product-purchase-panel.tsx`, shown only when out of stock), `src/app/(shop)/account/stock-alerts/page.tsx`, `src/components/account/stock-alerts-view.tsx`. Account nav has "কুপন" and "স্টক অ্যালার্ট".
- API checked with curl on the running compiled backend (port 4108, kb_a08): `/me/coupons`, `/me/stock-alerts`, `/cart/coupons/best`, `/me/orders/:n/invoice`, `POST /me/orders/:n/cancel` (needs an allowed Origin header; returns CANCELLED). Test customer: a08-1798002904@example.test (its order KB-261223-9X5KKD was cancelled by this test).
- Referrer-Policy/CSRF (status item): already fixed in code. `payments.controller.ts` sets `Referrer-Policy: strict-origin` on the sandbox page; helmet default `no-referrer` remains elsewhere (no other API HTML form found). Not changed by me (A05/A01 files).
- Dev verification: `next dev` on port 3208 (NEXT_DIST_DIR=.next-a08, production API mode). Pages checked in browser as guest: /invoice (unavailable state, no console errors after `instant = false`), /account/coupons (guest prompt), /product/gf-gift-box (add to cart), /cart (auto-apply and remove).
Typecheck: `npx tsc --noEmit` clean. Eslint: clean on all touched files. Vitest: full suite run (see final report).

Not done / blocked:
- Browser sign-in for the signed-in checks (cancel dialog, owner invoice, wallet list, stock-alert list). The auto-mode permission check blocked reading a local test password from the scratchpad, so I stopped there. The API calls above cover the server side. Needs the user's OK for a different approach (for example, the user signs in and checks, or an approved test password).
- Back-in-stock button: no out-of-stock product in kb_a08 to see it in the browser; not visually verified.
- Production build (`next build`, .next-a08) blocked by another agent's route `src/app/admin/print/invoice/[orderNumber]` (useParams outside Suspense during prerender). Not my file; the build has not passed in this tree yet.
- Admin invoice and delivery label (A06 UI) not touched. Admin risk flags etc. not touched.
- Next steps for owner: sign in with the test account in the browser; check cancel, invoice print (print preview), wallet and stock-alert lists; then re-run production build once the admin route is fixed.

