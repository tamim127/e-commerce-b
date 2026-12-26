# API contracts (index; v1 2026-12-23)

Detailed per-module docs: `engineering/contracts/api-*.md` (owned by each agent) and the generated OpenAPI at `GET /api/docs` (UI) / `GET /api/docs-json`. This file fixes the conventions and the route surface so all agents can build against it in parallel. Changing a route or shape here goes through the TL (`DECISION_LOG.md`).

## Conventions

- Base path `/api/v1`. JSON UTF-8. Health endpoints also at `/health` and `/health/ready` (no prefix) for orchestrators.
- Single resource: the object itself. Lists: `Page<T>` = `{ items, total, page, pageSize }`; query `page` (1-based, default 1), `pageSize` (default 20, max 100), `sort` (`field` or `-field`, whitelisted per endpoint), filters as plain query params.
- Errors: HTTP status + `{ code, message, fieldErrors?, requestId }`. `message` is user-safe Bengali. Codes: `VALIDATION_FAILED` 400, `UNAUTHENTICATED` 401, `FORBIDDEN` 403, `NOT_FOUND` 404, `CONFLICT`/`EMAIL_TAKEN`/`IDEMPOTENCY_CONFLICT` 409, `OUT_OF_STOCK` 409 (`details.lines`), `PRICE_CHANGED` 422, `COUPON_INVALID` 422, `RATE_LIMITED` 429 (+`Retry-After`), `INTERNAL` 500. Orders/payments (A05, details in contracts/api-orders.md): `CART_EMPTY`, `CART_INVALID`, `SHIPPING_METHOD_UNAVAILABLE`, `PAYMENT_METHOD_UNAVAILABLE`, `INVALID_STATUS_TRANSITION`, `PAYMENT_REQUIRED`, `REFUND_INVALID`, `WEBHOOK_INVALID`, `PAYMENT_PROVIDER_ERROR` 502 (the payment gateway failed or answered unexpectedly). Header `X-Order-Token`: guest order access token (payment status, payment initiate, guest order detail).
- Validation: class-validator DTOs, `whitelist + forbidNonWhitelisted + transform`; field errors keyed by DTO property name.
- Money: JSON number in Taka, at most 2 decimals. IDs: UUID strings. Dates: ISO 8601 UTC (`Z`); the UI renders in Asia/Dhaka.
- Phone: Bangladeshi mobile normalised to `01XXXXXXXXX` (11 digits, `^01[3-9]\d{8}$`).
- Request id: `X-Request-Id` accepted or generated, echoed in the response header and error body.
- Auth: opaque session token in httpOnly cookie `kb_session` (Secure in production, SameSite=Lax, Path=/). Sessions stored hashed (SHA-256) in DB, sliding expiry 30 days, absolute 90 days. State-changing requests must pass the Origin check (Origin/Referer host == WEB_ORIGIN host) - implemented by A03 as part of the global guard.
- Guest cart: httpOnly cookie `kb_cart` (opaque cart token). Merged into the user cart on login (`POST /cart/merge` is also called automatically by login).
- Idempotency: `Idempotency-Key` header (UUID) required on `POST /orders` and `POST /payments/initiate`; same key + same body returns the stored response; same key + different body = 409 `IDEMPOTENCY_CONFLICT`.
- Rate limits (@nestjs/throttler): auth endpoints 5/min/IP+email, contact/newsletter 5/10min/IP, track-order 10/10min/IP, global default 120/min/IP.

## Permission catalogue (strings used in `@RequirePermissions`)

`dashboard:read`, `products:read`, `products:write`, `products:publish`, `categories:write`, `media:write`, `inventory:read`, `inventory:write`, `orders:read`, `orders:write`, `orders:refund`, `payments:read`, `customers:read`, `customers:write`, `coupons:write`, `campaigns:write`, `reviews:moderate`, `content:write`, `settings:write`, `communication:read`, `communication:write`, `roles:manage`, `audit:read`.
Seeded roles (A02 seed, A03 semantics): `customer` (none), `support` (dashboard:read, orders:read, customers:read, communication:*, reviews:moderate), `catalog_manager` (products:*, categories:write, media:write, inventory:*, coupons:write, campaigns:write, content:write), `order_manager` (orders:*, payments:read, customers:read, inventory:read), `admin` (`*`).

## Route surface (owner in brackets)

Public / customer
- [A01] `GET /health`, `GET /health/ready`
- [A03] `POST /auth/register` -> 201 SessionUser + cookie; `POST /auth/login`; `POST /auth/logout`; `GET /auth/me` -> `SessionUser {id, fullName, email, phone, emailVerified, roles, permissions}`; `POST /auth/verify-email {token}`; `POST /auth/verify-email/resend`; `POST /auth/password-reset {email}` -> 202 always; `POST /auth/password-reset/confirm {token, password}`; `POST /auth/change-password {currentPassword, newPassword}`; `GET /auth/sessions`; `DELETE /auth/sessions/:id`
- [A03] `GET|PATCH /me/profile`; `GET|POST /me/addresses`; `PATCH|DELETE /me/addresses/:id`; `POST /me/addresses/:id/default`
- [A04] `GET /products` (q, category, brand, minPrice, maxPrice, minRating, inStock, sort=relevance|popular|newest|rating|price-asc|price-desc, page, pageSize) -> `Page<ProductSummary> & { facets }`; `GET /products/:slug` -> ProductDetail (variants, images, attributes, rating); `GET /products/:slug/related`; `GET /products/slugs` (for the Next proxy 404 check); `GET /categories` (tree); `GET /categories/:slug`; `GET /brands`; `GET /search/suggestions?q=`; `GET /products/:slug/reviews`; `POST /products/:slug/reviews` (auth, verified purchase required)
- [A04] `GET /cart`; `POST /cart/items {productId, variantId?, quantity}`; `PATCH /cart/items/:itemId {quantity}`; `DELETE /cart/items/:itemId`; `DELETE /cart`; `POST /cart/merge`; `POST /cart/coupon {code}`; `DELETE /cart/coupon`. Cart response carries server-computed `lines[{id, product, variant, quantity, unitPrice, lineTotal, available, issue?}]`, `subtotal`, `discount`, `coupon`, `itemCount`.
- [A04] `GET /me/wishlist`; `PUT /me/wishlist/:productId`; `DELETE /me/wishlist/:productId`
- [A04] `GET /campaigns/active` -> `{ flashSale?: {startsAt, endsAt, products[]}, banners[] }`
- [A05] `GET /shipping/methods`; `POST /checkout/quote {shippingAddress, shippingMethodId, couponCode?}` -> server totals from the current cart; `POST /orders` (Idempotency-Key; guest or customer; body: customer, shippingAddress, billingAddress?, shippingMethodId, paymentMethod, note?) -> Order; `GET /me/orders`; `GET /me/orders/:orderNumber`; `POST /me/orders/:orderNumber/cancel`; `POST /orders/track {orderNumber, phone}` -> public tracking view (no PII beyond masked name); `GET /payments/methods`; `POST /payments/initiate {orderNumber}` -> `{ provider, status, redirectUrl? }`; `POST /payments/webhooks/:provider` (signature-verified); `GET /orders/:orderNumber/payment-status` (owner or guest access token)
- [A06] `POST /contact`; `POST /newsletter` -> 202; `GET /newsletter/confirm?token=`; `POST /newsletter/unsubscribe {token}`; `GET /content/home`; `GET /content/site` (business info, contact, social, SEO defaults); `GET /content/pages/:slug` (policies)

Admin (`/admin/...`, session + permission)
- [A03] `GET /admin/customers`, `GET /admin/customers/:id`, `PATCH /admin/customers/:id/status`; `GET /admin/roles`, `POST|PATCH|DELETE /admin/roles/:id`, `GET /admin/permissions`, `PUT /admin/users/:id/roles`; `GET /admin/staff`
- [A04] `/admin/products` CRUD (+ `POST /:id/publish`, `/unpublish`, variants, images); `/admin/categories` CRUD; `/admin/brands` CRUD; `POST /admin/media` (multipart, images only, 5 MB, re-encoded check by magic bytes) -> `{ id, url }`; `GET /admin/inventory`, `POST /admin/inventory/adjust`, `GET /admin/inventory/movements`; `/admin/coupons` CRUD; `/admin/campaigns` CRUD (flash sales, banners); `GET /admin/reviews`, `PATCH /admin/reviews/:id {status}`
- [A05] `GET /admin/orders` (status, paymentStatus, q, date range), `GET /admin/orders/:orderNumber`, `POST /admin/orders/:orderNumber/status {status, note}`, `POST /admin/orders/:orderNumber/cancel`, `POST /admin/orders/:orderNumber/refunds`; `GET /admin/payments`; `/admin/shipping-methods` CRUD
- [A06] `GET /admin/dashboard/overview`, `GET /admin/dashboard/sales-trend?days=`, `GET /admin/dashboard/low-stock`; `GET|PUT /admin/settings`; `/admin/content/*` (home sections, hero banners, pages/policies, SEO); `GET /admin/contact-submissions`, `PATCH /admin/contact-submissions/:id`; `GET /admin/newsletter-subscribers` (+ CSV export); `GET /admin/audit-logs` [A01 provides the service, A06 the controller]

## Order and payment state machines (A05 implements, A06/A08 display)

Order: `PENDING_PAYMENT -> CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED`; `PENDING_PAYMENT|CONFIRMED|PROCESSING -> CANCELLED`; `DELIVERED -> RETURNED` (admin). COD orders start at `CONFIRMED` with payment `PENDING` (collected on delivery). Payment: `PENDING -> AUTHORIZED? -> PAID`; `PENDING -> FAILED -> (retry) PENDING`; `PAID -> PARTIALLY_REFUNDED|REFUNDED`. Payment becomes PAID only from a verified webhook/server-side verification, never from a browser redirect.
