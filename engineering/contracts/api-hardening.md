# Contract: backend hardening round (2026-12-24)

Changed behaviour of the API after the security/capacity audits (`SECURITY_AUDIT_V2.md`, `CAPACITY_AND_DDOS_AUDIT.md`). Every number is a
configuration value (`backend/.env.example`, `ENVIRONMENT_VARIABLES.md`). Tests: `backend/test/hardening-*.e2e-spec.ts`,
`backend/src/common/hardening.spec.ts`.

## Order spam (H2)

| Control | Where | Default | Answer |
|---|---|---|---|
| Per IP (IPv6 per /64) | `POST /orders` `@OrderThrottle` | 10 / 10 min | `429 RATE_LIMITED` + `Retry-After` |
| Per phone and per email (attempts, counted before any work) | `OrdersService.place` | 6 / 60 min each | `429 RATE_LIMITED` + `details.retryAfter` |
| Open (unconfirmed) orders per phone | `OrdersService.place`, inside the order transaction under a per-phone advisory lock | setting `orderMaxOpenPerPhone` = **3** (1-50) | `429 ORDER_LIMIT_REACHED`, `details: { open, max }`, no stock taken |

"Open" = prepaid orders in `PENDING_PAYMENT` plus COD orders still `CONFIRMED` (staff have not moved them to `PROCESSING`).
Applies to guests and signed-in customers. Stock stays protected by the DB `CHECK (stock >= 0)` and the conditional decrement.

Background jobs (`JobsModule`, in-process, Redis lock when Redis is usable, off in `NODE_ENV=test`):

- `expire-unpaid` every `ORDER_JOBS_INTERVAL_MINUTES` (5): cancels prepaid orders past `PAYMENT_PENDING_TTL_MINUTES` (releases stock). The cancel re-checks the status under the order lock (`onlyIfStatus`).
- `cod-auto-cancel`: owner setting **`codAutoCancelHours`**, default `null` = **OFF**. When set (1-720 h), COD orders still `CONFIRMED` after that many hours are cancelled with the note "COD অর্ডার N ঘণ্টার মধ্যে নিশ্চিত করা হয়নি (স্বয়ংক্রিয় বাতিল)", stock and coupon use are released. Orders staff moved to `PROCESSING` are never touched.
  **Admin note** (shown under the field in Settings > Operations): enabling it can cancel real customers' orders, so staff must confirm new COD orders by phone within the chosen time. A COD order is never cancelled silently: the customer gets the normal cancellation mail and the status history shows the reason.
- `retention`: see `ops-retention.md`.

New settings (admin `PUT /admin/settings`, not public): `orderMaxOpenPerPhone` (int 1-50, default 3), `codAutoCancelHours` (int 1-720 or null, default null).

## Other rate limits

- `POST /cart/coupon`: 10 / 10 min / IP. `POST /cart/items`: 60 / min / IP. New cookie-less guest carts (rows created): 120 / hour / IP (`429`, `Retry-After`).
- Login: existing `IP+email` 5 / min **plus** (a) per ACCOUNT: `AUTH_LOCKOUT_FAILURES` (10) failed logins in `AUTH_LOCKOUT_WINDOW_MINUTES` (15) lock logins for that email from any IP until the window ends (`429`, even with the right password; unknown emails lock the same way, so existence is not revealed; a successful login resets the count); (b) per IP across emails: `AUTH_IP_FAILURE_LIMIT` (30) failed logins in 10 min, then `429` for that IP (60 different emails from one IP hit it). Only FAILED logins count towards (a) and (b), so shared mobile IPs are not punished for successes.
- Every per-IP key uses the client IP with IPv6 reduced to its **/64** (`ipRateKey`).
- Redis down: memory fallback is kept. Commands only run while the client is `ready` and a circuit breaker is closed (3 consecutive failures open it for 10 s, then one probe). Per-command timeout 500 ms (was 1 s per request). Boot waits up to 2 s for Redis.

## Sessions

- Staff/admin (any role other than `customer`): **8 h idle / 7 d absolute** (`STAFF_SESSION_IDLE_HOURS`, `STAFF_SESSION_ABSOLUTE_DAYS`); customers keep 30 d / 90 d. Longer staff sessions that already exist are cut to this at their next request.
- Password change (`POST /auth/change-password`): ALL sessions are revoked and the caller receives a fresh session cookie.
- Role change (`PUT /admin/users/:id/roles`): all sessions of that user are revoked (they sign in again).
- `PATCH /me/profile` with a changed `email` needs **`currentPassword`** (`400 VALIDATION_FAILED`, `fieldErrors.currentPassword` when missing or wrong; rate-limited like change-password); other sessions are revoked, the current one survives. Name/phone changes do not need it.
- No 2FA (owner has not decided).

## Capacity (H3)

- pg pool: `DB_POOL_MAX` (20), wait `DB_POOL_TIMEOUT_MS` (3000), idle `DB_IDLE_TIMEOUT_MS`; also read from `connection_limit` / `pool_timeout` in `DATABASE_URL`. Server-side `statement_timeout` 15 s and `idle_in_transaction_session_timeout` 30 s per connection.
- Load shedding: more than `DB_POOL_QUEUE_MAX` (40) requests waiting for a connection => `503 SERVICE_UNAVAILABLE` + `Retry-After` (`LOAD_SHED_RETRY_AFTER_S`). `/health*` and `/payments/webhooks/*` are never shed.
- Handler timeout `HTTP_HANDLER_TIMEOUT_MS` (30 s): a hanging request is answered `503` (exports and `/admin/media` exempt). Node `server.requestTimeout` = `HTTP_REQUEST_RECEIVE_TIMEOUT_MS` (120 s).
- Migration `20261224090000_hardening_indexes` (additive, indexes only): `orders(customer_email)`, `orders(lower(customer_email))`, `users(lower(email))`, GIN trigram on `products.sku`, `products.slug`, `product_variants.sku`, `brands.name`, `users.email`, `users.full_name`. Plain `CREATE INDEX IF NOT EXISTS` (a short SHARE lock on small tables); `CONCURRENTLY` is not allowed inside a Prisma migration batch. For a large table, create the same index by hand with `CONCURRENTLY` first, the migration then skips it.

## Tokens at rest

- Password-reset, email-verification and guest order tokens were already stored only as SHA-256 hashes (`token_hash`, `guest_access_token_hash`); no data migration or dual lookup was needed.
- The plaintext copies were elsewhere: (1) `idempotency_keys.response_body` held the guest `accessToken` of `POST /orders`. It is now stripped before storing; a replay of the same `Idempotency-Key` returns the order plus a NEW `accessToken` (the old hash is replaced). (2) `email_outbox` held reset/verify/confirm links. A really delivered token mail is redacted immediately; with `MAIL_TRANSPORT=outbox` (the live stack, where the stored link is the only delivery) the body is kept for `RETENTION_TOKEN_MAIL_HOURS` (48 h; tokens expire in 24 h or less) and then replaced by a placeholder.

## Config and guards

- `NODE_ENV=production` fails fast (all problems listed) on: `TRUST_PROXY=false`, `COOKIE_SECURE=false`, `SWAGGER_ENABLED=true`, `THROTTLE_ENABLED=false`, `PAYMENT_SANDBOX_ENABLED=true`, `APP_URL` pointing at localhost. `ALLOW_UNSAFE_PRODUCTION_CONFIG=true` is a logged opt-out.
- `NEXT_PUBLIC_APP_MODE` must be exactly `demo` or `production` (anything else throws at import). Unset: `demo` for development/test, `production` for a production build.
- Admin image URLs (categories, brands, products, campaigns): `/media/...` or https from `MEDIA_ALLOWED_IMAGE_HOSTS` (`*.host` wildcard ok). Empty list: any https in development, no remote host in production.
- Seeds: `prisma/seed.ts` exports `assertSeedableAccount` / `isDemoAccountEmail` (refuse demo and `example.test` addresses when `NODE_ENV=production`), refuses `SEED_ADMIN_EMAIL` demo values in production and warns about demo staff accounts already present.
- Money helpers: one implementation in `common/money.ts`; `checkout/domain/totals.ts` and `catalog/domain/money.ts` re-export it under the old names. Outputs pinned by `common/money.characterisation.spec.ts` (golden file).
