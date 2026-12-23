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
