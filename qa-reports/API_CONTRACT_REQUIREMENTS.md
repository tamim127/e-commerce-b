# API CONTRACT REQUIREMENTS (frontend side)

Status legend: **CONFIRMED** = already a requirement in the repository (existing code comments, types or flows that a backend must satisfy). **PROPOSED** = shape designed by the frontend; the backend owner may change it, and the single adapter (`src/services/*`) changes with it. Nothing here is implemented as a backend.

## Conventions (all endpoints)

- Base URL: `API_BASE_URL` (server) / same-origin BFF route for browser calls (PROPOSED, avoids widening CSP `connect-src` beyond `'self'`).
- JSON, UTF-8, `Accept-Language: bn`. Money is an integer number of Taka. Dates are ISO 8601 with offset (+06:00).
- Authentication: httpOnly, Secure, SameSite=Lax session cookie (PROPOSED). Never `localStorage` for credentials or tokens (the frontend currently keeps a demo user record there; that goes away).
- **Error body** (PROPOSED, typed as `ApiErrorBody` in `src/types/api.ts`): `{ "code": "VALIDATION_FAILED", "message": "<Bengali, user-safe>", "fieldErrors": { "email": "…" } }`. HTTP 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 422 semantic, 429 rate limited (with `Retry-After`), 5xx server.
- Frontend error handling (CONFIRMED, implemented): `errorMessage()` in `backend.service.ts` returns the offline message when `navigator.onLine` is false, `ApiError.message` for API errors, a "service not available yet" text for `BackendUnavailableError` and a generic message otherwise; forms show it in a `role="alert"` box (`FormError`). Field errors should be mapped with `form.setError`.
- Timeouts: 8 s for catalogue reads (CONFIRMED in code), 15 s suggested for writes. Retries: reads retry via the route error boundary button and the 30 s circuit breaker; **writes are never retried automatically** (risk of duplicate orders); use an idempotency key header `Idempotency-Key` on `POST /orders` and payments (PROPOSED).
- Loading/empty/failure states are described per endpoint; the UI components already exist unless stated.

## 1. Authentication

| Operation | Method / path | Status | Frontend location |
|---|---|---|---|
| Register | `POST /auth/register` | CONFIRMED (code comment) | `registerRequest` ← `components/auth/register-form.tsx` |
| Login | `POST /auth/login` | CONFIRMED | `loginRequest` ← `login-form.tsx` |
| Logout | `POST /auth/logout` | PROPOSED | `auth-store.signOut` (also clears local orders) |
| Current session | `GET /auth/me` | PROPOSED | replaces the persisted `kroybela-auth` store on load |
| Request reset | `POST /auth/password-reset` | CONFIRMED | `passwordResetRequest` ← `forgot-password-form.tsx` |
| Confirm reset | `POST /auth/password-reset/confirm` | PROPOSED | new page needed (not built; no reset email exists yet) |

- Register request: `{ fullName (<=80), email, phone (01[3-9]xxxxxxxx, normalised), password (>=8, contains a digit and a non-digit) }` → 201 `SessionUser { fullName, email }` + cookie. Errors: 409 `EMAIL_TAKEN`, 400 validation.
- Login request: `{ email, password }` → 200 `SessionUser`. 401 `INVALID_CREDENTIALS` (same message for unknown email and wrong password). 429 after repeated failures.
- Password reset request: `{ email }` → always 202 (no account enumeration).
- Validation: mirror the zod schemas in `components/auth/*` (the backend must validate again).
- States: submit button shows "অপেক্ষা করুন…"; failure shows `FormError`; no empty state.

## 2. Profile and addresses (PROPOSED)

| Operation | Method / path | Request | Response |
|---|---|---|---|
| Get profile | `GET /me/profile` | - | `{ fullName, email, phone, addresses[] }` |
| Update profile | `PATCH /me/profile` | `{ fullName?, phone? }` | updated profile |
| List/create/update/delete address | `GET/POST /me/addresses`, `PATCH/DELETE /me/addresses/{id}` | `Address` fields (`label, fullName, phone, division, district, upazila, addressLine, isDefault`) | `Address` |

Frontend: `components/account/profile-form.tsx`, `addresses-manager.tsx`, `stores/auth-store.ts` (currently local only; not reachable in production mode because there is no login). Auth required. Validation = `addressSchema` in `lib/checkout.ts`. Loading: skeleton; empty: "no saved addresses" (exists); failure: toast + inline error; delete keeps the existing confirm step.

## 3. Catalogue

| Operation | Method / path | Status |
|---|---|---|
| Product list | `GET /products` | CONFIRMED shape: `{ products: Product[]; reviews?: Review[] }` (see `loadProductionCatalog`) |
| Product detail | `GET /products/{slug}` | PROPOSED |
| Categories | `GET /categories` | PROPOSED (today static in `data/categories.ts`; 11 top-level with children) |
| Brands | derived from products | CONFIRMED (frontend derives); a `GET /brands` endpoint is optional |
| Variants | embedded in `Product.variantOptions` / `variants[]` | CONFIRMED type shape (`src/types`), pricing and stock per variant |
| Product slugs (for 404 decisions in `proxy.ts`) | server-side from the same source | CONFIRMED need |

- Auth: public. Cache: the frontend caches for about 1 hour (`cacheLife("hours")`); a webhook or `revalidateTag` call on product change is needed for freshness (BUG-042).
- Required `Product` fields the UI depends on: `id, slug, name, description, price, compareAtPrice?, images[], categoryId, brandId, brandName, stock, rating, reviewsCount, isActive, deliveryDays, attributes[]`. A record that fails the mapper is skipped and logged, not fatal.
- Loading: route skeletons (`loading.tsx`, section fallbacks). Empty catalogue: category/search empty states (exist). Failure: error boundary with retry (production) / logged fallback (demo only). Retry: manual button + 30 s breaker.
- Frontend location: `services/catalog.service.ts` only.

## 4. Search, filtering, sorting, pagination

- Today computed on the frontend from the full catalogue (`lib/product-query.ts`): query params `q, sort (relevance|popular|newest|rating|price-asc|price-desc), page, brand, minPrice, maxPrice, minRating, attr.*`.
- PROPOSED server contract once the catalogue is large: `GET /products?q=&category=&brand=&minPrice=&maxPrice=&minRating=&sort=&page=&pageSize=` → `{ items, total, facets: { brands[], priceRange, attributes[] } }`. Keep the same query-param names in the site URLs so links and Back/scroll behaviour keep working.
- Suggestions: `GET /search/suggestions?q=` (currently the local route `/api/search/suggestions`) → `{ products[], categories[], brands[] }`; debounce 250 ms, abort on new input (implemented).
- States: skeleton grid, "no results" with popular terms (exists), error state with retry.

## 5. Cart and wishlist

- Today local (zustand, key `kroybela-cart`, `kroybela-wishlist`, synced across tabs). Local-only is acceptable for guests.
- PROPOSED for signed-in users: `GET/PUT /me/cart` (`{ lines: [{ productId, variantId|null, quantity }] }`) and `GET/PUT /me/wishlist` (`{ productIds[] }`), merge on login (server wins on price/stock; client wins on intent). Stock validation response: per-line `available` and `unitPrice`.
- Frontend: `stores/cart-store.ts`, `wishlist-store.ts`, `lib/cart.ts` (`resolveCartLines`). Failure: keep local state, show toast; never block browsing.

## 6. Coupons and delivery quote

- Coupon validate (PROPOSED): `POST /cart/coupon` `{ code, lines }` → `{ valid, discount, freeDelivery, reason? }`. Frontend: `components/cart/coupon-form.tsx`, `lib/coupons.ts`. Demo coupons exist only in demo mode; production shows no coupon UI until this exists.
- Delivery quote (PROPOSED): `POST /delivery/quote` `{ district, upazila, method, subtotal }` → `{ cost, estimateDays }`. Today the rules live in `lib/checkout.ts` (`shippingCost`) and are business assumptions to confirm.

## 7. Checkout, orders, tracking

| Operation | Method / path | Status | Frontend |
|---|---|---|---|
| Create order | `POST /orders` | CONFIRMED (code comment) | `orderRequest(CreateOrderRequest): Promise<Order>` ← `checkout-view.tsx` |
| Order history | `GET /me/orders` | PROPOSED | `components/account/account-pages.tsx` |
| Order detail | `GET /me/orders/{orderNumber}` | PROPOSED | account order page |
| Track by number + phone | `POST /orders/track` | CONFIRMED (code comment, `trackOrderRequest`) | `track-order-form.tsx` |

- Create order request: `{ customer: { fullName, phone, email? }, shippingAddress, deliveryMethod, paymentMethod, couponCode?, lines: [{ productId, variantId|null, quantity }], note? }` with header `Idempotency-Key`. **The server prices the order** and returns the final `Order` (`id, orderNumber, items, totals, status, createdAt`). The client must show the server's totals.
- Auth: optional (guest checkout), linked to the account when a session exists (BUG-066).
- Errors: 409 `OUT_OF_STOCK` with per-line detail, 422 `PRICE_CHANGED`, 400 validation with `fieldErrors`.
- Track: rate-limit (429), identical "not found" for wrong number or phone; response: order status timeline.
- States: submit disabled + label while pending; failure `FormError` (cart is kept); success clears the cart and goes to `/checkout/success?order=`; the success page must read the order from the server, not from local storage, once the backend exists.
- The order-number prefix `BP-` in demo data is a leftover of an earlier project name; the backend decides the real numbering (business decision).

## 8. Payments (PROPOSED; nothing exists today)

- Cash on delivery is the only method and is labelled demo. For card/mobile wallets: `POST /payments/initiate` `{ orderNumber, method }` → `{ redirectUrl | clientSecret }`, gateway callback handled server-side, `GET /orders/{n}/payment` → `{ status: pending|paid|failed }`. The frontend must show "paid" only from this response, never from the redirect URL parameters. PCI scope stays with the gateway's hosted page.

## 9. Contact and newsletter

- `POST /contact` `{ name, email, phone?, subject, message }` → 202 (CONFIRMED). `POST /newsletter` `{ email }` → 202, consent timestamp stored, double opt-in recommended (CONFIRMED endpoint, PROPOSED details). Both need bot protection (BUG-033): CAPTCHA token or rate limit, validated server-side.

## 10. Promotions and campaigns

- Flash sale window is configured by environment today (`NEXT_PUBLIC_FLASH_SALE_START/END`). PROPOSED: `GET /campaigns/active` → `{ flashSale?: { startsAt, endsAt, productIds[] } , banners[] }` so marketing can change them without a rebuild. The frontend already hides the section when dates are missing, invalid or past, and re-checks with the browser clock.

## 11. Reviews

- Read: included in the catalogue response or `GET /products/{slug}/reviews?page=` (PROPOSED). Write: `POST /products/{slug}/reviews` `{ rating 1-5, title?, body }`, auth required, purchase verification and moderation server-side (PROPOSED). The frontend has no review form today; reviews are display-only (demo feed reviews are English sample text).

## 12. Operations

- `GET /health` for uptime checks (PROPOSED). CORS: allow the site origin only. Error reports: the frontend can POST JSON to `NEXT_PUBLIC_ERROR_REPORT_URL` (implemented, off by default).

## Integration checklist for the backend developer

1. Implement the endpoint; keep the response types in `src/types/api.ts` (change them if the contract differs).
2. Replace the matching function body in `src/services/backend.service.ts` (or `catalog.service.ts`); keep the signature, throw `ApiError` with the body above.
3. Widen CSP `connect-src` only if the browser calls the API directly.
4. Delete the demo branch of that function (it is guarded by `requireDemo()`), run `npm test`, then the browser suites in `qa-reports/tests`.
