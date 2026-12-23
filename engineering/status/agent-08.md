# Agent 08 status (Frontend/Backend integration)

Updated: 2026-12-23

## Done (code compiles: root `npx tsc --noEmit` clean for my files; `npx eslint` clean on owned paths; `npx vitest run` 95/95)
- `src/lib/api/`: `client.ts` (apiFetch signature unchanged; + onUnauthenticated hook, Retry-After, createLatestRequest, newIdempotencyKey, isAbortError), `dto.ts`, `mappers.ts` (all DTO -> domain), `catalog.ts` (use cache + cacheLife + cacheTag), `storefront.ts` (auth/account/orders/cart/wishlist/checkout/payments/contact/newsletter/reviews), `form-errors.ts`, `revalidate.ts`, `cart-view.ts`.
- `POST /api/revalidate` (STOREFRONT_REVALIDATE_SECRET, tag whitelist, expire 0). Proxy uses `GET /products/slugs` + `GET /categories` in production (fail open), skips `/admin` and `/media`.
- Services: catalog (prod API, demo unchanged), backend.service (prod API; unconfigured/unreachable -> BackendUnavailableError), checkout.service (quote, idempotent order, payment initiate/status, guest token in sessionStorage), content.service (`/content/site`), promotions.service (`/campaigns/active`).
- Stores: auth (prod: no persistence, /auth/me, 401 -> expired prompt, cart kept), cart (prod: server cart truth, serial queue, merge/reconcile, coupon API), wishlist (prod: account sync + merge on login), session-events bus.
- Pages/components: reset-password, verify-email (new), account (profile incl. email change, change password, sessions, addresses CRUD, orders list/detail/cancel), cart, checkout (server methods/quote/Idempotency-Key/field errors/sandbox redirect), success (API order + payment status polling), track order, contact, reviews form, sitemap/robots, product/category/contact/about pages.

## In progress
- Colocated Vitest tests for client/mappers/stores/services.

## Next
1. Tests (src/lib/api/*.test.ts, src/stores/*.test.ts, src/services/*.test.ts).
2. Verify against real API on 4108/kb_a08 when A04/A05 ready (A03 auth ready).
3. Docs: engineering/FRONTEND_INTEGRATION_REPORT.md, engineering/contracts/frontend-adapter.md.

## Requests to others
- A04: call `POST {WEB}/api/revalidate` with tags on catalogue changes; ProductSummary should include fields listed in frontend-adapter.md.
- A05: guest order read `GET /orders/:orderNumber` + payment-status authorised by header `x-order-token` (token returned as `guestAccessToken` from POST /orders).
- A07: FlashSaleSection -> `getFlashSaleWindow()`; footer/header business info -> `getSiteInfo()`; product-card/mega-menu/home-showcase use static CATEGORIES (ids differ from API ids in production).

## Blockers
- none (backend modules for catalogue/orders still in progress).
