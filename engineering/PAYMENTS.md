# Payments (A05)

Status 2026-12-23: **Cash on delivery is the only real method. The `sandbox` provider is a development/test simulation. No real gateway is connected.** No real money moves anywhere in this codebase.

Code: `backend/src/modules/payments/**` (providers, state machine, webhooks), `backend/src/modules/orders/**` (order side, refunds, initiate route).

## Provider interface

`backend/src/modules/payments/providers/payment-provider.ts`

```ts
interface PaymentProvider {
  readonly code: "COD" | "SANDBOX" | "STRIPE" | "SSLCOMMERZ" | "BKASH" | "NAGAD";
  readonly displayName: string;
  availability(): { enabled: boolean; reason?: "NOT_CONFIGURED" | "DISABLED" | "DISABLED_IN_PRODUCTION"; requiredEnv: string[] };
  initiate(input: { paymentId, orderNumber, amountPaisa, currency: "BDT", customer }): Promise<{ status; redirectUrl?; providerRef? }>;
  verifyWebhook(req: { headers; rawBody: string }): VerifiedWebhookEvent; // throws WebhookVerificationError
  fetchStatus(paymentId, providerRef?): Promise<{ status; amountPaisa?; raw }>;
  refund(input: { paymentId, providerRef?, amountPaisa, reason? }): Promise<{ status: "SUCCEEDED" | "PENDING" | "FAILED"; providerRefundId? }>;
}
```

Adapters only report provider data. `PaymentsService` applies all state changes:

- **A payment becomes PAID (or AUTHORIZED) only from a verified source**: a signature-checked webhook (`WEBHOOK`) or a server-side status fetch (`STATUS_FETCH`). The one exception is `COD_COLLECTION`: staff marking a COD order DELIVERED records the cash as collected. Browser redirects and query parameters never change payment state (e2e test: `?status=paid` is ignored).
- PAID also requires the reported amount to equal the payment amount (`AMOUNT_MISMATCH` otherwise, recorded on the event).
- Transitions not allowed by the state machine are ignored and recorded on the event (for example a late FAILED after PAID).
- PAID on a `PENDING_PAYMENT` order moves it to `CONFIRMED`. PAID arriving for an order that was already CANCELLED creates a `PENDING` refund for staff (`PAID_AFTER_CANCEL`).

Payment state machine (`payments/domain/payment-state-machine.ts`): `PENDING -> AUTHORIZED -> PAID`, `PENDING -> PAID`, `PENDING|AUTHORIZED -> FAILED -> PENDING` (retry), `PENDING|AUTHORIZED|FAILED -> CANCELLED`, `PAID -> PARTIALLY_REFUNDED -> REFUNDED`, `PAID -> REFUNDED`.

## Providers

| Code | Checkout `paymentMethod` | State | Notes |
|---|---|---|---|
| COD | `cod` | **active** (`PAYMENT_COD_ENABLED=true` default) | Order starts CONFIRMED, payment PENDING until DELIVERED (cash collected). Refunds are manual records (SUCCEEDED at once: staff returned the money outside the system). |
| SANDBOX | `sandbox` | dev/test only | Needs `PAYMENT_SANDBOX_ENABLED=true` and `PAYMENT_SANDBOX_SECRET` (>= 16 chars). **Always refused when `NODE_ENV=production`.** Not listed by `GET /payments/methods` unless enabled. |
| STRIPE | `card` | disabled, `NOT_CONFIGURED` | Adapter placeholder; refuses every operation. |
| SSLCOMMERZ | `sslcommerz` | disabled, `NOT_CONFIGURED` | Same. |
| BKASH | `bkash` | disabled, `NOT_CONFIGURED` | Same. |
| NAGAD | `nagad` | disabled, `NOT_CONFIGURED` | Same. |

Choosing a disabled method at checkout returns `422 PAYMENT_METHOD_UNAVAILABLE` (`details.reason`). `GET /payments/methods` reports each method's real availability; the storefront must not offer a disabled method as working.

## Sandbox flow (development and tests only)

1. `POST /api/v1/orders` with `paymentMethod: "sandbox"` creates the order as `PENDING_PAYMENT`, payment `PENDING`, stock reserved, `nextAction: "PAY"`.
2. `POST /api/v1/payments/initiate {orderNumber}` (headers `Idempotency-Key`, plus `X-Order-Token` for guests) returns `{ provider: "SANDBOX", status: "PENDING", redirectUrl }`.
3. **Hosted page**: `GET /api/v1/payments/sandbox/:paymentId?token=<HMAC page token>` (public; `token` binds the page to the payment, so a wrong token gives 404). The page states that it is a simulation and has two buttons:
   - **"পেমেন্ট সফল (success)"**
   - **"পেমেন্ট ব্যর্থ (fail)"**
   Both POST a form (`token`, `outcome=success|fail`) to `POST /api/v1/payments/sandbox/:paymentId/complete`.
4. The backend builds the event the simulated gateway would send, signs it with HMAC-SHA256 (`PAYMENT_SANDBOX_SECRET`; header `X-KB-Sandbox-Signature: t=<unix>,v1=<hex>` over `"<t>.<rawBody>"`, 5-minute tolerance) and runs it through **the same verification and processing as `POST /payments/webhooks/sandbox`**. This happens in-process: there is no HTTP call, so no Origin header or session cookie is involved.
5. Redirect `303` to `${APP_URL}/checkout/success?order=<orderNumber>`. The success page must read `GET /api/v1/orders/:orderNumber/payment-status` and show "paid" only when that response says so.
6. On failure the payment becomes FAILED and the order stays `PENDING_PAYMENT` (`canRetry: true`). Calling `initiate` again creates a new payment attempt (`attempt + 1`). Use a new `Idempotency-Key` for each attempt.
7. Unpaid prepaid orders are cancelled and their stock released after `PAYMENT_PENDING_TTL_MINUTES` (default 60) via `POST /admin/orders/expire-unpaid`. **Ops must schedule this (cron); no scheduler is running yet.**

The sandbox "remote ledger" used by `fetchStatus`/reconciliation is in memory and resets when the process restarts.

## Webhooks

`POST /api/v1/payments/webhooks/:provider` (public; server-to-server, so it sends no Origin and no cookie, which passes A03's CSRF check).

- The signature is verified over the **raw body** (`rawBody: true` at bootstrap, done by A01). Invalid or missing signatures return `400 WEBHOOK_INVALID` and are stored as `PaymentEvent(signatureValid=false, providerEventId="unverified_<uuid>")` for audit.
- Valid events are stored once per `(provider, providerEventId)` (unique index). A replay returns `{ received: true, duplicate: true }` and changes nothing.
- Unknown provider path: 404.

## Refunds

- Admin: `POST /admin/orders/:orderNumber/refunds {amount, reason, paymentId?}` (permission `orders:refund`). The amount must be greater than 0 and at most paid minus (refunded + pending). Otherwise `422 REFUND_INVALID`.
- COD: the refund is a manual record, SUCCEEDED immediately. Payment status becomes PARTIALLY_REFUNDED or REFUNDED.
- Provider payments: the refund is created PENDING inside the DB transaction, then the adapter's `refund()` is called **after commit** and the result is recorded (SUCCEEDED updates payment and order, FAILED is kept for staff).
- Cancelling a paid order (customer or staff, before SHIPPED) creates a full refund automatically.

## Reconciliation

`POST /admin/payments/:id/reconcile` (permissions `payments:read` + `orders:write`) asks the provider for its status, compares it with the local status, applies only verified forward transitions, and appends the record (`checkedAt, local, remote, match, applied, actorId`; the last 20 are kept) to `Payment.providerData.reconciliations`. COD has no remote ledger: the result is `UNKNOWN` and staff compare against courier cash reports. Webhook history: `GET /admin/payments/:id/events`.

## Environment

| Var | Default | Notes |
|---|---|---|
| `PAYMENT_COD_ENABLED` | `true` | |
| `PAYMENT_SANDBOX_ENABLED` | `false` | dev/test only; ignored in production |
| `PAYMENT_SANDBOX_SECRET` | (none) | >= 16 chars; required when the sandbox is enabled |
| `PAYMENT_PENDING_TTL_MINUTES` | `60` | payment window for prepaid orders |
| `ORDER_NUMBER_PREFIX` | `KB` | business decision |
| `TRACK_ORDER_LIMIT` | `10` | per IP per 10 minutes |

These keys need adding to `backend/.env.example` (owned by A01; requested).

## What each real provider needs (blocker B2)

| Provider | Merchant/business prerequisites | Env (adapter `requiredEnv`) | Integration work |
|---|---|---|---|
| Stripe (cards) | Stripe account in a supported country for the legal entity (Bangladesh entities usually cannot open one directly: a business decision) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY` | Checkout Session or PaymentIntent; webhook `checkout.session.completed` / `payment_intent.succeeded`, verified with `Stripe-Signature` over the raw body; refunds API |
| SSLCOMMERZ (cards, MFS) | SSLCOMMERZ merchant agreement, store ID | `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_SANDBOX` | Session API -> GatewayPageURL; IPN plus **mandatory server-side Order Validation API** before PAID; refund API |
| bKash | bKash merchant account (tokenized checkout) | `BKASH_APP_KEY`, `BKASH_APP_SECRET`, `BKASH_USERNAME`, `BKASH_PASSWORD`, `BKASH_BASE_URL` | Grant token -> create payment -> callback -> **execute + query payment server-side** (no signed webhook, so PAID comes from `fetchStatus`); refund API |
| Nagad | Nagad merchant account, key pair exchange | `NAGAD_MERCHANT_ID`, `NAGAD_MERCHANT_PRIVATE_KEY`, `NAGAD_PG_PUBLIC_KEY`, `NAGAD_BASE_URL` | Initialize (RSA-signed) -> complete -> callback -> **verify payment server-side**; refunds per merchant agreement |

Each adapter must implement the interface above and add its provider-specific signature or verification inside `verifyWebhook`/`fetchStatus`. Nothing else in the order or payment flow changes. Sandbox credentials from each provider should be tested in a staging environment before live keys are used.

## Business decisions required

1. Which gateways to contract (SSLCOMMERZ alone covers cards and MFS; bKash/Nagad direct is cheaper per transaction but more work).
2. COD policy: limits (maximum order value, areas), fees, whether COD orders need phone confirmation before PROCESSING.
3. Refund policy: who may refund, time limits, whether a cancelled order gives its coupon use back (current default: yes).
4. Payment window for prepaid orders (current default 60 minutes) and whether expired orders auto-cancel (needs a scheduler).
5. Order number prefix (`KB`).
6. VAT: rate, inclusive or exclusive, whether shipping is taxable (`tax_rates` table; current default 0 %, UNCONFIRMED).
7. Shipping fees and zones (seeded from storefront assumptions, UNCONFIRMED: standard 60 / free from 1500, express 150, pickup 0).
