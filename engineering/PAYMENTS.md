# Payments (A05)

Status 2026-12-23: **Cash on delivery is the only active method. The `sandbox` provider is a development/test simulation. SSLCommerz is implemented against the SSLCommerz *sandbox* only and stays disabled until credentials are configured; the live host is refused unless explicitly allowed (see "SSLCommerz").** No real money moves anywhere in this codebase.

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
| SSLCOMMERZ | `sslcommerz` | **implemented (sandbox)**; disabled (`NOT_CONFIGURED`) until `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` and `PAYMENT_CALLBACK_BASE_URL` are set; `LIVE_NOT_ALLOWED` for the live host without `SSLCOMMERZ_ALLOW_LIVE=true` | Hosted payment page (cards + MFS). See "SSLCommerz" below. |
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

## SSLCommerz

Code: `payments/providers/sslcommerz.provider.ts` (adapter), `payments.service.ts` (`confirmSslcommerzReturn`, `refreshPendingRefunds`, `finalizeRefund`), `payments.controller.ts` (return route). Endpoints follow the official `sslcommerz/SSLCommerz-NodeJS` library (Integration v4); developer.sslcommerz.com refused automated fetches, so re-check against the merchant docs before going live.

| Purpose | Request |
|---|---|
| Session init | `POST {host}/gwprocess/v4/api.php` (form) -> `GatewayPageURL` = `redirectUrl` |
| Order validation | `GET {host}/validator/api/validationserverAPI.php?val_id=...` |
| Transaction query, refund, refund query | `GET {host}/validator/api/merchantTransIDvalidationAPI.php` (`tran_id` / `bank_tran_id`+`refund_amount`+`refund_remarks`+`refe_id` / `refund_ref_id`) |

Host: `https://sandbox.sslcommerz.com` when `SSLCOMMERZ_SANDBOX` is not `false`; `https://securepay.sslcommerz.com` only when `SSLCOMMERZ_SANDBOX=false` **and** `SSLCOMMERZ_ALLOW_LIVE=true` (otherwise the provider reports `LIVE_NOT_ALLOWED` and checkout returns 422 `PAYMENT_METHOD_UNAVAILABLE`).

### Flow

1. `POST /orders` with `paymentMethod: "sslcommerz"` -> order `PENDING_PAYMENT`, payment `PENDING`, `nextAction: "PAY"`.
2. `POST /payments/initiate {orderNumber}` -> the adapter opens a session. `tran_id` = `<orderNumber>-A<attempt>` (the provider reference; unique per attempt). Callback URLs are built from `PAYMENT_CALLBACK_BASE_URL`:
   - `success_url` / `fail_url` / `cancel_url`: `{base}/api/v1/payments/sslcommerz/return/{success|fail|cancel}`
   - `ipn_url`: `{base}/api/v1/payments/webhooks/sslcommerz`
   Gateway errors return 502 `PAYMENT_PROVIDER_ERROR` (the order stays payable; retry with a new `Idempotency-Key`).
3. The shopper pays on the SSLCommerz hosted page (`redirectUrl`).
4. **IPN** (server-to-server) `POST /payments/webhooks/sslcommerz`: `verify_sign` is checked when present (official PHP-library rule: md5 over the `verify_key` fields **present in the body** plus `store_passwd`=md5(password), ksorted, `k=v` joined with `&`; listed-but-absent keys such as `value_c`/`value_d` are skipped). On a mismatch only key names are recorded (`verify_key`, `missing`, `unsigned`), never values; then the payment is **always** confirmed with the validation API. A bad signature is `400 WEBHOOK_INVALID` and stored as unverified. If SSLCommerz cannot be reached during confirmation the IPN gets 503 (SSLCommerz retries) instead of being recorded as forged.
5. **Browser return** `POST /payments/sslcommerz/return/:outcome` (`@Public()` + `@CrossSiteCallback()`, TL-approved for this route only, because the gateway posts cross-site without our cookie or Origin). Reads **only** `tran_id` and `val_id`; any `status`/`amount` in the body is ignored. It triggers the same server-side validation, then 303-redirects to `${APP_URL}/checkout/success?order=<orderNumber>`, or to `${APP_URL}/track-order` for an unknown `tran_id`.
6. The success page reads `GET /orders/:orderNumber/payment-status`; for a PENDING SSLCommerz payment that call also asks SSLCommerz (`fetchStatus` via the transaction query). So the return + polling path confirms payments even when the IPN cannot reach the API.

### Confirmation rules (security)

- PAID only from the validation API: status `VALID` or `VALIDATED`, `tran_id` equal to the payment's provider reference, currency `BDT`, amount equal to the payment amount (`AMOUNT_MISMATCH` otherwise). The IPN body and the browser return are only triggers.
- **Provider reference is authoritative**: the payment is looked up by `tran_id` (`provider + providerReference` unique). A `value_a`/payment id in the body that points at another payment is refused, and a `val_id` belonging to another transaction is refused. This blocks replaying a cheap genuine transaction against a more expensive payment.
- `risk_level=1`: the payment is held as `AUTHORIZED` (order stays `PENDING_PAYMENT`). Staff review it and accept with `POST /admin/payments/:id/reconcile {"acceptRisk": true}`, which re-validates first and then marks it PAID.
- Provider facts (`val_id`, `bank_tran_id`, `risk_level`, card brand/issuer country) are merged into `Payment.providerData`; status-fetch results are stored as idempotent `PaymentEvent`s with id `val:<val_id>` (the same id the IPN uses, so IPN + return do not double-apply).
- `store_passwd` is never logged, stored or put in an error message (errors never contain request URLs).

### IPN signature: security notes

- **Signature scheme** (`matchVerifySign` in `sslcommerz.provider.ts`). This is the official PHP/Python library rule, confirmed on 2026-12-23 by replaying a real sandbox IPN offline. Take the `verify_key` fields, sorted by key and joined as `k=v` with `&`, plus `store_passwd`:
  - `verify_sign` = md5 of that string, with `store_passwd` = md5(password);
  - `verify_sign_sha2` = sha256 of that string, with `store_passwd` = sha256(password). It is preferred when present.

  The real IPN body that reaches us has **no `tran_date`**, although `verify_key` lists it and the gateway signs it. So when a VALID IPN fails and listed keys are missing, the adapter calls the validation API for that `val_id` and **our** `tran_id`. That call is made for every VALID IPN anyway. It fills only the missing listed keys from that answer (body values always win) and checks once more. The matched scheme is stored on the event (`payload.signScheme`, e.g. `sha256+filled:tran_date`).

  Unconfirmed variants (missing keys signed as empty, sha256 with md5(password)) are not accepted.
- **On a mismatch** the rejected event's `processingError` and the log hold key names only: `verify_key`, `missing` (listed but absent) and `unsigned` (present but not signed). Never values, never the password.
- **Sandbox only:** when the sandbox host is configured, the raw IPN body (max 16 KB) is also stored as `payload.sandboxRawBody` on the rejected event, for offline replay against candidate schemes. Replay it with `matchVerifySign(parseBody(raw), password)` in a local script that prints only the scheme name. An IPN body carries no credential, because SSLCommerz never sends `store_passwd`. This is never captured in live mode.
- **Safety net:** a shopper who closes the browser must not stay PENDING because one IPN failed verification. When the signature does not verify:
  - The caller still gets 400 `WEBHOOK_INVALID`, and nothing in the body is trusted.
  - The only field used is our own `tran_id`, and only to look up a payment.
  - If that payment exists and is PENDING, the server runs the same check as the browser return without a `val_id`: the transaction query by **our** `tran_id` (`merchantTransIDvalidationAPI`), then the validation API. Only that answer is applied, under the usual rules (VALID/VALIDATED, tran_id, BDT, exact amount, risk hold).
  - A forged IPN can therefore at most make us ask SSLCommerz about one of our own pending payments. That is throttled to one query per `tran_id` per minute (per API instance), and there is no query for unknown or non-PENDING `tran_id`s, so forged IPNs cannot cause unbounded outbound calls.
  - Covered by e2e tests: a forged amount and val_id still settle from the gateway's real answer; repeated forged IPNs cause one query; an unknown tran_id causes none.

### Refunds and reconciliation

- A refund calls the SSLCommerz refund API and stays `PENDING` until the refund query reports it refunded. `POST /admin/payments/:id/reconcile` refreshes pending refunds (`refreshPendingRefunds`) and finalizes them (`finalizeRefund`: payment `PARTIALLY_REFUNDED`/`REFUNDED`). A declined refund is kept as FAILED for staff.
- Reconcile runs the transaction query and applies only verified forward transitions (same rules as above).

### Local development

- The IPN needs a public HTTPS URL. Locally use a tunnel and set `PAYMENT_CALLBACK_BASE_URL` to the tunnel's origin (the API, not the Next app). Without a tunnel the browser return also cannot reach `localhost` from SSLCommerz in some browsers; the payment-status polling still confirms the payment.
- Sandbox credentials go in `backend/.env` only (owner-supplied; never commit, never log). Live sandbox check: `SSLCOMMERZ_LIVE_SANDBOX=1 npx jest --config test/jest-e2e.config.cjs test/sslcommerz-live.e2e-spec.ts` (skips without credentials). A full check also needs one manual payment on the hosted sandbox page through the tunnel (IPN, return, refund).
- Automated tests use mocked HTTP (unit) and an in-test fake gateway (e2e, `test/orders.e2e-spec.ts`), including forged-return and forged-IPN cases.

### Routing (owner decision, open)

Only `paymentMethod: "sslcommerz"` reaches SSLCommerz. The storefront's `card`, `bkash` and `nagad` choices still map to the disabled STRIPE/BKASH/NAGAD adapters. Whether those choices should go through SSLCommerz (which covers cards and MFS) is a business decision; nothing is rerouted in code.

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
| `TRACK_ORDER_LIMIT` | `10` | per IP per 10 minutes (Redis when `REDIS_URL` is set, per-process memory otherwise) |
| `SSLCOMMERZ_STORE_ID` | (empty) | secret-ish; `backend/.env` only |
| `SSLCOMMERZ_STORE_PASSWORD` | (empty) | **secret**; `backend/.env` / secret store only, never logged |
| `SSLCOMMERZ_SANDBOX` | `true` | `false` selects the live host (also needs `SSLCOMMERZ_ALLOW_LIVE=true`) |
| `SSLCOMMERZ_ALLOW_LIVE` | `false` | safety switch for real payments; keep `false` outside an approved production rollout |
| `PAYMENT_CALLBACK_BASE_URL` | (empty) | public origin of the **API** that SSLCommerz calls (IPN + browser return), e.g. `https://api.example.com`; a tunnel URL in local dev |

All keys are in `backend/.env.example` with empty secret values.

## What each real provider needs (blocker B2)

| Provider | Merchant/business prerequisites | Env (adapter `requiredEnv`) | Integration work |
|---|---|---|---|
| Stripe (cards) | Stripe account in a supported country for the legal entity (Bangladesh entities usually cannot open one directly: a business decision) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PUBLISHABLE_KEY` | Checkout Session or PaymentIntent; webhook `checkout.session.completed` / `payment_intent.succeeded`, verified with `Stripe-Signature` over the raw body; refunds API |
| SSLCOMMERZ (cards, MFS) | SSLCOMMERZ merchant agreement, store ID | `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_SANDBOX`, `PAYMENT_CALLBACK_BASE_URL` (+ `SSLCOMMERZ_ALLOW_LIVE=true` for live) | **Done for sandbox** (see "SSLCommerz"). Remaining: real sandbox run with owner credentials, manual hosted-page payment via tunnel, live credentials + approval |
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
