# Frontend adapter contract (storefront <-> API)

Owner: Agent 08. Scope: how the Next.js storefront (repo root) talks to the NestJS API (`backend/`). Route and shape
details of the API itself live in `engineering/API_CONTRACTS.md` and `engineering/contracts/api-*.md`; this file
describes only what the storefront calls and how it maps, caches and reports errors.

## 1. Transport

| Caller | Base URL | Cookies | Client IP |
|---|---|---|---|
| Browser (client components, stores) | same origin `/api/v1/...`, rewritten by `next.config.ts` to `API_INTERNAL_URL/api/v1/...` (also `/media/...`) | first-party `kb_session`, `kb_cart` sent automatically (`credentials: "same-origin"`) | the rewrite passes the incoming `X-Forwarded-For` through unchanged |
| Server (RSC, route handlers, proxy) | `API_INTERNAL_URL/api/v1` | none unless the caller passes `cookie` | none unless the caller passes `forwardedFor`; cached catalogue reads send `X-Internal-Caller` instead (see 6) |

- Single entry point: `apiFetch<T>(path, options)` in `src/lib/api/client.ts`. Options: `json`, `body`, `query`
  (empty values dropped), `idempotencyKey`, `cookie` (server only), `forwardedFor` (server only), `internalCaller` (server only, D15), `timeoutMs` (default 15 s; catalogue reads 8 s; `POST /orders` 30 s), plus normal `RequestInit`.
- `API_INTERNAL_URL` unset = demo mode / no backend: server calls throw `ApiError(503, BACKEND_NOT_CONFIGURED)`.
  The app mode switch is `NEXT_PUBLIC_APP_MODE` (`src/config/app-mode.ts`, `IS_DEMO`).
- Browser `X-Forwarded-For`, `X-Real-IP`, `Forwarded` and `Cookie` headers are never set by the client; any such
  header passed through `headers` is removed.

## 2. What the storefront calls

Catalogue (server, cached; `src/lib/api/catalog.ts`, through `src/services/catalog.service.ts`):
`GET /products` (filters, sort, paging), `GET /products/:slug`, `GET /products/:slug/related`, `GET /products/slugs`
(proxy 404 check, sitemap), `GET /categories`, `GET /brands`, `GET /search/suggestions?q=` (via
`/api/search/suggestions`), `GET /products/:slug/reviews`, `GET /campaigns/active`, `GET /content/site`.

Customer (browser; `src/lib/api/storefront.ts`):
- auth: `POST /auth/register|login|logout`, `GET /auth/me`, `POST /auth/password-reset`, `/auth/password-reset/confirm`,
  `/auth/verify-email`, `/auth/verify-email/resend`, `/auth/change-password`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`
- account: `GET|PATCH /me/profile`, `/me/addresses` (+ `/:id`, `/:id/default`), `GET /me/orders`, `/me/orders/:n`, `POST /me/orders/:n/cancel`
- cart: `GET|DELETE /cart`, `POST /cart/items`, `PATCH|DELETE /cart/items/:id`, `POST|DELETE /cart/coupon`, `POST /cart/merge`
- wishlist: `GET /me/wishlist`, `PUT|DELETE /me/wishlist/:productId`
- checkout: `GET /shipping/methods`, `GET /payments/methods`, `POST /checkout/quote`, `POST /orders` (Idempotency-Key),
  `POST /payments/initiate` (Idempotency-Key, `x-order-token` for guests), `GET /orders/:n/payment-status`, `GET /orders/:n` (guest, `x-order-token`)
- public: `POST /orders/track`, `POST /contact`, `POST /newsletter`, `GET /newsletter/confirm?token=`,
  `GET /products/:slug/reviews/eligibility`, `POST /products/:slug/reviews`

Admin dashboard (Agent 06) uses the same `apiFetch`; `src/lib/admin/session.ts` calls `GET /auth/me` server-side with
the incoming cookie and `X-Forwarded-For`.

## 3. Mapping rules (`src/lib/api/dto.ts` -> `src/lib/api/mappers.ts`)

- DTOs are typed loosely (optional fields, `null` tolerated); mappers turn them into the UI types in `src/types`.
  Components never read DTOs.
- Money: JSON number in Taka -> `number`; strings are parsed; invalid -> 0. `compareAtPrice` only when greater than price.
- Product: `categoryId` from `category.id ?? categoryId`; `categoryName` from `category.name` (product cards show it
  when there is no brand); `brandName` from `brand.name ?? brandName`; rating clamped 0..5; images resolved to absolute
  or `/media/...` URLs.
- Categories: the API tree is flattened (`parentId`); category ids are API UUIDs. Static `src/data/categories.ts` is
  demo data only; production components must take categories from `getAllCategories()/getTopCategories()` and match
  by slug when a slug is hard-coded (home showcase).
- Orders: status enums upper-case on the wire -> lower-case UI status (`returned` included). Tracking view:
  `placedAt ?? createdAt`.
- Site content: `GET /content/site` nested `contact`/`social` -> flat `SiteContent`; empty values become `""` and are
  hidden; an explicit `NEXT_PUBLIC_*` value fills a gap (`getSiteInfo()`).
- Campaigns: `flashSale` only when both dates exist and form a valid window (`getFlashSaleWindow()`); "live now" is
  decided in the browser (`FlashSaleGate`).
- Payment methods: rendered exactly as `GET /payments/methods` lists them; the storefront sends back the method id it
  got. Routing a method to a provider (SSLCommerz or disabled providers) is decided by the API, not the storefront.

## 4. Errors

- Non-2xx -> `ApiError { status, code, message, fieldErrors?, retryAfter?, requestId? }` (`src/types/api.ts`). Non-JSON
  bodies get code `INTERNAL` and a generic Bengali message.
- `callApi()` (`src/services/backend.service.ts`) turns "not configured", network `TypeError` and 502/503(HTTP_ERROR)/504
  from the rewrite into `BackendUnavailableError`; all other errors propagate.
- `errorMessage()` picks what the user sees: offline message, API `message` (already user-safe Bengali), 429 fallback,
  generic fallback. Field errors go to react-hook-form via `applyFieldErrors()` (`src/lib/api/form-errors.ts`).
- 401 on any non-auth path while signed in -> `onUnauthenticated` listeners: the auth store drops the user, keeps the
  cart, shows "session ended" and emits the `expired` session event.
- Checkout specifics: `OUT_OF_STOCK` / `PRICE_CHANGED` reload the server cart and the quote; `hasIssues` on the server
  cart blocks submit (API answers `CART_INVALID` otherwise, shown as the form error); `IDEMPOTENCY_CONFLICT` resets the
  attempt key; retries of the same attempt reuse the same Idempotency-Key.
- Catalogue reads: 404 -> `null`/`notFound()`; other failures during `next build` defer the section to request time
  (`deferToRequestTime`, short cache life); at request time they throw to the nearest error boundary, except
  decorative data (site info, flash sale), which logs and falls back.

## 5. Cache and refresh

- Catalogue reads use `"use cache"` + `cacheLife("hours")` (suggestions: `"minutes"`) and tags: `catalog`, `products`,
  `product:<slug>`, `reviews`, `reviews:<slug>`, `categories`, `brands`, `campaigns`, `content`. The revalidate route also
  accepts `category:<slug>` (no read uses it yet; `categories` covers category pages).
- Refresh: `POST /api/revalidate` with `Authorization: Bearer <STOREFRONT_REVALIDATE_SECRET>` (>= 16 chars, constant-time
  compare) and `{ "tags": [...] }` (max 50, allow-list in `src/lib/api/revalidate.ts`); 401 wrong secret, 400 unknown
  tag, 503 when the secret is not configured. Each tag is expired immediately (`revalidateTag(tag, { expire: 0 })`).
- The proxy keeps product slugs/categories in an in-memory TTL cache for the 404 check.
- Customer data (cart, account, orders, wishlist, payment status) is never cached: browser fetches only.

## 6. Auth cookie flow and client IP

- `kb_session`: opaque, httpOnly, SameSite=Lax, Path=/, Secure in production, set by `POST /auth/register|login`,
  cleared by `POST /auth/logout`. The browser never sees the token; the storefront keeps no auth data in
  `localStorage` (a demo leftover is deleted on load). `GET /auth/me` on load decides signed-in state.
- `kb_cart`: guest cart token, httpOnly. On login the API merges the guest cart into the user cart and clears
  `kb_cart` in the same response (expected; the cart store then re-reads `GET /cart`).
- State-changing requests are same-origin, so the API Origin check passes.
- Guest order access tokens (`x-order-token`) live in `sessionStorage` only.
- Cookies are scoped to the host, not the port: every app on `localhost` shares `kb_session`/`kb_cart`. Do not run two
  storefront/API pairs in one browser profile (see FRONTEND_INTEGRATION_REPORT, cookie investigation).
- Client IP (FS-101, DECISION_LOG D14): request-time server code forwards the incoming `X-Forwarded-For` unchanged:
  `apiFetch(path, { ...(await incomingRequestHeaders()), cache: "no-store" })` (`src/lib/api/request-context.ts`).
  Absent header -> nothing sent; no other IP header is forwarded. Cached (`"use cache"`) reads must not forward it:
  their responses are shared by all users.
- Internal caller (D15): cached public catalogue GETs from the Next server (`src/lib/api/catalog.ts`: products list,
  detail, related, reviews, slugs, categories, brands, search suggestions, active campaigns; `src/proxy.ts`: slugs,
  categories) pass `internalCaller: true`. `apiFetch` then sends `X-Internal-Caller: <INTERNAL_API_SECRET>` only on the
  server, only when that env var is set and only when no `forwardedFor` is sent; the API counts these in its
  internal-caller bucket (THROTTLE_INTERNAL_LIMIT) instead of the Next server IP. A caller-supplied `x-internal-caller`
  header is always removed; browser fetches never send it. Not used on `/content/site` (not in the API's D15 list) or on
  auth, cart, checkout, orders, payments. `INTERNAL_API_SECRET` is server-only (never `NEXT_PUBLIC_*`), the same value as
  the API's, 32-256 chars; empty = header not sent (calls then share the Next server IP bucket).

## 7. Features v2 calls (Agent 08: #15 to #18)

All go through `apiFetch` in `src/lib/api/features-a08.ts`. Browser calls use the same-origin rewrite; the cookie or the guest `x-order-token` (never a URL) identifies the order.

| Client function | Endpoint | Behaviour when the endpoint is missing (404/405/501) |
|---|---|---|
| `couponWalletApi.list()` | `GET /me/coupons` | `null`: the wallet shows "not available yet" |
| `couponWalletApi.best()` | `GET /cart/coupons/best` | `null`: no auto-apply |
| `stockAlertsApi.create(productId, {variantId, email?})` | `POST /products/:id/stock-alerts` | error message; the button stays |
| `stockAlertsApi.list()` / `remove(id)` | `GET /me/stock-alerts`, `DELETE /me/stock-alerts/:id` | `list` returns `null`; `remove` throws |
| `orderActionsApi.cancel(n, reason?, token?)` | `POST /me/orders/:n/cancel` | throws (shown in the dialog) |
| `invoiceApi.get(n, token?)` | `GET /me/orders/:n/invoice` | `null` on 401/403/404/405/501: "invoice not available" |

Invoice shape: `mapInvoice` maps the backend InvoiceView (see FEATURES_V2.md "Changes"). Money is Taka. The QR code on the invoice is drawn in the browser from `trackingUrl` with `src/lib/qr.ts` (byte mode, level M, versions 1 to 10). It is verified against a reference encoder in `src/lib/qr.test.ts`.

Security notes: cookie-authenticated POSTs need an allowed `Origin` (CSRF guard, 403 `ORIGIN_MISMATCH` otherwise). The sandbox HTML form page sets `Referrer-Policy: strict-origin` on its own response, which overrides the helmet default `no-referrer` (that default would send `Origin: null`).
