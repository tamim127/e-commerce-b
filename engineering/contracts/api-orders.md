# API: checkout, orders, payments, shipping, tax (A05)

Base `/api/v1`. Conventions as in `engineering/API_CONTRACTS.md`. Money is in Taka (JSON numbers with 2 decimals); all calculation is in integer paisa on the server. Payments: see `engineering/PAYMENTS.md`.

## Public / customer

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/shipping/methods` | public | Active methods: `{id, code, name, nameEn, description, baseRate, freeShippingThreshold, minDeliveryDays, maxDeliveryDays, requiresAddress, unconfirmed}` |
| POST | `/checkout/quote` | optional | Body `{shippingMethodId (uuid or code), shippingAddress?: {division?, district?}, couponCode?}`. Uses the **server cart** (`kb_cart` cookie or user cart). Returns `{lines[], coupon, shippingMethod{fee, listFee, waivedBy?}, subtotal, discount, shipping, tax, total, currency, taxInfo{rate, inclusive, confirmed}, blocked}`. `blocked=true` when a line has `issue` (UNAVAILABLE, VARIANT_REQUIRED, OUT_OF_STOCK). |
| POST | `/orders` | optional | Header **`Idempotency-Key`** (8-128 chars, e.g. a UUID). Body below. 201 -> `OrderView & { accessToken? (guests, returned ONCE), nextAction: "PAY" | null }`. Hardening: limits per IP, per phone/email and per open orders (`429 RATE_LIMITED` / `429 ORDER_LIMIT_REACHED`); the token is not stored in `idempotency_keys`, a replay of the same key returns a NEW `accessToken` (see `contracts/api-hardening.md`) |
| GET | `/orders/:orderNumber` | owner session **or** `X-Order-Token` | `OrderView`; anyone else gets 404 |
| GET | `/orders/:orderNumber/payment-status` | owner or token | `{orderNumber, orderStatus, paymentStatus, provider, amount, attempt, canRetry}`; for a PENDING provider payment the server asks the provider first (`fetchStatus`) |
| POST | `/orders/track` | public | `{orderNumber, phone}` -> `{orderNumber, status, statusLabel, paymentStatus, customerName (masked), placedAt (ISO), total (Taka number, grand total incl. shipping/tax/discount; same as `OrderView.total`), shippingMethod, itemCount, timeline[]}`. No address, phone, email or item prices. Identical 404 for a wrong number or phone. 10 per 10 min per IP (`TRACK_ORDER_LIMIT`; shared via Redis when `REDIS_URL` is set, per-process memory otherwise), then 429 `RATE_LIMITED` with `Retry-After` |
| GET | `/me/orders` | session | `Page<OrderView>`; claims eligible guest orders first (rule below) |
| GET | `/me/orders/:orderNumber` | session | own orders only (404 otherwise) |
| POST | `/me/orders/:orderNumber/cancel` | session or guest `X-Order-Token` (`@OptionalAuth`; anyone else 404) | `{reason?}`. Customers may cancel only from `PENDING_PAYMENT` or `CONFIRMED`; otherwise 409 `INVALID_STATUS_TRANSITION` (Bengali "contact support" message). A second cancel of an already CANCELLED order is 409 `ORDER_ALREADY_CANCELLED` (Bengali "অর্ডারটি ইতিমধ্যে বাতিল করা হয়েছে।"; not idempotent 200, nothing is restocked or refunded again). A payment held `AUTHORIZED` (SSLCommerz risk hold) gives 409 `PAYMENT_UNDER_REVIEW`. Restocks, releases the coupon and cancels open payments; a paid payment gets a full refund through the existing refund flow (after commit; a FAILED refund is kept for staff). Sends the Bengali "order-cancelled" mail |
| GET | `/me/orders/:orderNumber/invoice` | session or guest `X-Order-Token` | Invoice view (see "Invoice view" below). `Cache-Control: private, no-store` |
| GET | `/admin/orders/:orderNumber/invoice` | `orders:read` | Same invoice view for staff. `Cache-Control: private, no-store` |
| GET | `/payments/methods` | public | `[{method, provider, name, enabled, reason?, simulated}]` |
| POST | `/payments/initiate` | owner or token | Header `Idempotency-Key`. `{orderNumber}` -> `{orderNumber, provider, status, redirectUrl?}`. Also used to retry after FAILED (new attempt). Gateway error -> 502 `PAYMENT_PROVIDER_ERROR`. |
| POST | `/payments/webhooks/:provider` | public (signature) | see PAYMENTS.md |
| GET/POST | `/payments/sandbox/:paymentId[/complete]` | public (page token) | dev-only hosted page (PAYMENTS.md) |
| POST | `/payments/sslcommerz/return/:outcome` | public, cross-site (`@CrossSiteCallback`) | SSLCommerz browser return (`outcome` = success, fail, cancel). Form body: only `tran_id` and `val_id` are read; the payment is validated server-side. Always 303: `${APP_URL}/checkout/success?order=<orderNumber>`, or `${APP_URL}/track-order` for an unknown `tran_id`. Not for storefront use |

### `POST /orders` body

```json
{
  "customer": { "fullName": "রহিম উদ্দিন", "phone": "01712345678", "email": "x@example.test" },
  "shippingAddress": { "fullName": "...", "phone": "01712345678", "division": "ঢাকা", "district": "ঢাকা", "upazila": "ধানমন্ডি", "addressLine": "বাড়ি ১২, রোড ৫", "postalCode": "1205" },
  "billingAddress": { "...": "optional, same shape" },
  "shippingMethodId": "standard",
  "paymentMethod": "cod",
  "couponCode": "OPTIONAL (overrides the cart coupon)",
  "note": "optional, <= 500",
  "expectedTotal": 960
}
```

- `customer.email` is required for guests. For signed-in customers it defaults to the account email.
- Phones accept Bengali digits and `+880`; they are normalised to `01XXXXXXXXX`.
- **The client never sends prices.** Unknown fields such as `total` or `items` are rejected (400, `forbidNonWhitelisted`). Lines and quantities come from the server cart; prices, stock, coupon, shipping and tax are recomputed from the DB inside the order transaction.
- `expectedTotal` (optional): the total the shopper saw. If it differs from the server total the response is `422 PRICE_CHANGED` with `details.quote` (the new quote). It is never used for pricing.
- Same key + same body (and same user/cart) returns the stored response. Same key + different body: `409 IDEMPOTENCY_CONFLICT`. While the first request is still running: `409 IDEMPOTENCY_IN_PROGRESS`.

Order transaction (one DB transaction): re-price lines (A04 `PricingService`, flash sales included) -> validate lines/coupon/expectedTotal -> create order + item snapshots (name, slug, sku, variant label, options, image, unit price, line total) + address snapshots + status history + payment record -> conditional stock decrement (A04 `InventoryService`, 409 `OUT_OF_STOCK` with `details.lines`) -> coupon redemption with atomic limit re-check (A04 `CouponService.redeem`, 422 `COUPON_INVALID`) -> clear cart -> audit. The confirmation email (outbox) is sent after commit; a mail failure never fails the order.

Initial state: COD -> `CONFIRMED` / payment `PENDING`. Other providers -> `PENDING_PAYMENT` / `PENDING`, with stock reserved until paid or expired.

### `OrderView`

`{id, orderNumber, status, statusLabel, paymentStatus, paymentMethod (cod|sandbox|card|bkash|nagad|sslcommerz), shippingMethod{id, code, name}, customer{fullName, email, phone}, isGuest, items[{id, productId, variantId, name, slug, sku, variantLabel, image, unitPrice, quantity, lineTotal}], shippingAddress, billingAddress, subtotal, discount, shipping, tax, total, currency, couponCode, note, cancelReason, cancellable, placedAt, createdAt, timeline[{status, at, note}], payment{id, provider, method, status, amount, refundedAmount, attempt, paidAt, failureMessage, createdAt} | null}`

Mapping to the storefront `Order` type (A08): `status` is UPPER_SNAKE (`PENDING_PAYMENT` maps to `pending`); `shipping` maps to `deliveryCharge`; `shippingMethod.code` maps to `deliveryMethod`.

### Guest order access and ownership rule

- `POST /orders` for a guest returns `accessToken` once. Only its SHA-256 is stored (`orders.guest_access_token_hash`). Send it as `X-Order-Token`. Note: the idempotency record (24 h) stores the full response including the token, so that a retried request returns it again.
- **A guest order is attached to an account only when the account's email is verified and equals the order's customer email** (case-insensitive). This runs on every login (A03 `AuthEventsService.onLogin`) and on `GET /me/orders`. Once attached, the guest token is invalidated. An unverified account never sees guest orders.

## Admin

| Method | Path | Permission | Notes |
|---|---|---|---|
| GET | `/admin/orders` | `orders:read` | filters `status`, `paymentStatus`, `q` (number, name, email, phone), `from`, `to` (ISO), `sort` (`placedAt`, `-placedAt`, `grandTotal`, `-grandTotal`), paging. Items include `allowedTransitions` |
| GET | `/admin/orders/:orderNumber` | `orders:read` | `AdminOrderView` (+ userId, all payments, refunds, timeline with from/actorId, ip, allowedTransitions) |
| POST | `/admin/orders/:orderNumber/status` | `orders:write` | `{status, note?, restock?}`. Enforced by the state machine (409 `INVALID_STATUS_TRANSITION`); history + `AuditService.record("order.status_change")`. `PENDING_PAYMENT -> CONFIRMED` is refused (409 `PAYMENT_REQUIRED`: only a verified payment confirms). `DELIVERED` on COD marks the payment PAID (cash collected). `RETURNED` restocks only with `restock: true`. `CANCELLED` runs the cancel flow |
| POST | `/admin/orders/:orderNumber/cancel` | `orders:write` | `{reason?}`; restock, coupon release, open payments CANCELLED, full refund if paid |
| GET | `/admin/orders/:orderNumber/invoice` | `orders:read` | Invoice view (below) |

**Risk flags.** `riskFlags: [{code, label, count?}]` is on each item of `GET /admin/orders` and on `GET /admin/orders/:orderNumber`. Codes: `REPEAT_PHONE_24H` (>= 3 orders from the same phone in 24 h; `count` = orders in the window), `PRIOR_CANCELLED_OR_RETURNED` (`count` = earlier cancelled/returned orders from that phone), `HIGH_VALUE_NEW_CUSTOMER` (first order above the `highValueOrderThreshold` business setting, default 10000), `ADDRESS_INCOMPLETE` (division, district or upazila missing, or the address line is under 10 characters or a single word). Computed in `order-risk.ts` with 5 queries per page (no N+1). Empty array when nothing applies.

## Invoice view

`{invoiceNumber ("INV-<orderNumber>"), orderNumber, invoiceDate, shop{name, nameEn, phone, email, address} (from business_settings storeName, storeNameEn, contactPhone, contactEmail, address), order{status, statusLabel, placedAt}, customer{fullName, phone, email}, shippingAddress, billingAddress, shippingMethod, payment{method, methodLabel, status, statusLabel}, lines[{name, variantLabel, sku, unitPrice, quantity, lineTotal}], subtotal, discount, shipping, tax, total, amountDue, currency, couponCode, note, amountInWordsBn, amountDueInWordsBn, trackingUrl}`. `amountDue` is 0 when the order is paid, refunded or cancelled. `trackingUrl` = `${APP_URL}/track-order?order=<orderNumber>` (printed as a QR code). Amounts in words use `domain/bangla-words.ts` (e.g. "এক হাজার পাঁচশত টাকা মাত্র").
| POST | `/admin/orders/:orderNumber/refunds` | `orders:refund` | `{amount, reason, paymentId?}` (PAYMENTS.md) |
| POST | `/admin/orders/expire-unpaid` | `orders:write` | cancels `PENDING_PAYMENT` orders older than `PAYMENT_PENDING_TTL_MINUTES` -> `{cancelled: [orderNumber]}` |
| GET | `/admin/payments` | `payments:read` | filters `status`, `provider`, `orderNumber`, `from`, `to`, paging |
| GET | `/admin/payments/:id/events` | `payments:read` | webhook/event log |
| POST | `/admin/payments/:id/reconcile` | `payments:read` + `orders:write` | provider vs local status. Body `{acceptRisk?: boolean}`: `true` accepts an SSLCommerz payment held AUTHORIZED for `risk_level=1` (re-validated first). Also refreshes PENDING provider refunds -> `{..., refunds: [{id, status}]}` |
| GET/POST/PATCH/DELETE | `/admin/shipping-methods[/:id]` | `settings:write` | CRUD; `rules` replaces the rule set (`{division?, district?, minSubtotal, maxSubtotal?, rate, priority, isActive, notes}`); DELETE is refused with 409 if any order used the method (deactivate it instead). All changes are audited |

## Order state machine

`PENDING_PAYMENT -> CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED -> RETURNED`; `PENDING_PAYMENT | CONFIRMED | PROCESSING -> CANCELLED`. Every change writes `order_status_history` (from, to, note, actor) under a row lock with an optimistic status guard (a concurrent change returns 409 `CONFLICT`).

## Shipping and tax rules

- Fee = most specific active `shipping_rate_rules` match (highest `priority`, then district > division > any, subtotal within `[minSubtotal, maxSubtotal)`), else `baseRate`. The fee is 0 for an empty cart, a 0-rate method, a FREE_SHIPPING coupon, or subtotal (before discount) >= `freeShippingThreshold`. Seeded values reproduce the storefront and are **UNCONFIRMED**.
- Tax = sum of active `tax_rates` (default: none, so 0 %, `taxInfo.confirmed=false`). Inclusive rates are reported without changing the total; exclusive rates are added on (subtotal - discount). Shipping is not taxed (open decision).

## Error codes added by this module

`CART_EMPTY` 422, `CART_INVALID` 422 (`details.lines`; also when the server cart has line issues, e.g. unavailable or out of stock), `SHIPPING_METHOD_UNAVAILABLE` 422, `PAYMENT_METHOD_UNAVAILABLE` 422, `PRICE_CHANGED` 422 (`details.quote`), `COUPON_INVALID` 422, `OUT_OF_STOCK` 409, `INVALID_STATUS_TRANSITION` 409 (`details.from/to`), `PAYMENT_REQUIRED` 409, `REFUND_INVALID` 422, `WEBHOOK_INVALID` 400, `PAYMENT_PROVIDER_ERROR` 502 (gateway refused/unreachable on initiate), `PAYMENT_UNDER_REVIEW` 409 (customer cancel while the payment is on risk hold), `ORDER_ALREADY_CANCELLED` 409 (cancel of a CANCELLED order, customer or staff), `SERVICE_UNAVAILABLE` 503 (also: provider unreachable while confirming an IPN, so the gateway retries), `RATE_LIMITED` 429 (track). (TL: please add the new codes to the catalogue in API_CONTRACTS.md.)

## Known limits

- Track-order limiter: Redis-backed (`orders/track-limiter.ts`, atomic INCR+PEXPIRE, SHA-256 hashed keys) when `REDIS_URL` is set and connected; falls back to per-process memory (never fails open).
- Customer cancel is refused while a payment is on risk hold (`PAYMENT_UNDER_REVIEW`); staff resolve it with reconcile and `acceptRisk`.
- The `highValueOrderThreshold` setting (default 10000) is read by risk flags; it is not in the A06 settings screen yet (request in DECISION_LOG).
- Flash-sale `campaignId` is stored on `OrderItem` and passed on restock, so cancelling gives back campaign `soldCount`.
- SSLCommerz is verified only with mocks/a fake gateway; the real sandbox run needs owner credentials (PAYMENTS.md). Routing of storefront `card`/`bkash`/`nagad` to SSLCommerz is an open owner decision.
- `expire-unpaid` must be scheduled by ops.
