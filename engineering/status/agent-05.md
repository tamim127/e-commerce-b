# Agent 05 status (Orders, Checkout, Payments, Shipping, Tax)

DB `kb_a05` (UTF8, migrations `20261223030923_init` + `20261223033515_order_item_campaign` applied, reference seed). Port 4105: never used (e2e runs in-process). No server or background process of A05 is running. Updated 2026-12-23 (STOPPED on owner request).

## Session 2026-12-23 (resumed, TL follow-up) — latest state
No A05 process running. DB kb_a05 up to date (3 migrations). Redis used: kb-redis DB 12 only (own random key prefixes; no FLUSHDB).

1. **POST /orders/track 500 "this.now is not a function"**: cause was the committed controller (HEAD 2674437) building A03's `FixedWindowLimiter` (now an alias of `AuthRateLimiter`, different constructor) with `(limit, window, Date.now, enabled)`. The working tree already uses A05's own `TrackOrderLimiter`, so it no longer happens (e2e tracking test 200/404/429 passes). Regression test added: `backend/src/modules/orders/orders.controller.spec.ts` (constructs the controller like Nest does and calls `track()`; 200 + 429/Retry-After).
2. **payments.controller.ts** compiles cleanly (`IsOptional` is imported; `tsc --noEmit` exit 0 for the whole backend). TL's `Referrer-Policy: strict-origin` change kept.
3. **Tracking view total**: `toTrackingView` now returns `total` (Taka number = `grandTotal`, same as `OrderView.total`); `placedAt` kept. e2e asserts `total === order.total` and `placedAt`. Contract updated.
4. **Docs**: `engineering/PAYMENTS.md` has a full "SSLCommerz" section (flow, endpoints, callback URLs, confirmation rules, provider-reference rule, risk hold, refunds, live switch, local tunnel, routing decision open). `engineering/contracts/api-orders.md`: return route, `acceptRisk`, `PAYMENT_PROVIDER_ERROR` 502, `CART_INVALID` from cart issues, track `total`, Known limits refreshed.
   **`.env.example`**: `backend/.env.example` already contains (uncommitted working tree) `SSLCOMMERZ_STORE_ID=`, `SSLCOMMERZ_STORE_PASSWORD=`, `SSLCOMMERZ_SANDBOX=true`, `SSLCOMMERZ_ALLOW_LIVE=false`, `PAYMENT_CALLBACK_BASE_URL=` (secrets empty) — verified, no edit needed.
   **For Agent 10 — FINAL variable names** (read by `payments/providers/sslcommerz.provider.ts`): `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD` (secret), `SSLCOMMERZ_SANDBOX` (default true), `SSLCOMMERZ_ALLOW_LIVE` (default false), `PAYMENT_CALLBACK_BASE_URL` (public origin of the API, no trailing path; callbacks are `{base}/api/v1/payments/...`). Provider is enabled only when STORE_ID, STORE_PASSWORD and a valid http(s) PAYMENT_CALLBACK_BASE_URL are set.
5. **Redis track limiter against real kb-redis (DB 12)**: track-limiter keys now use A01's `THROTTLE_KEY_PREFIX` (`<prefix>track:<sha256>`) so environments/test apps sharing one Redis do not collide. New opt-in spec block: `TRACK_LIMITER_REDIS_URL=redis://127.0.0.1:6379/12 npx jest src/modules/orders/track-limiter.spec.ts` -> 5/5 (atomic count across two limiter instances, TTL set, no raw IP in keys, window reset; deletes only its own keys; refuses any DB other than 12). Also `REDIS_URL=redis://127.0.0.1:6379/12` orders e2e -> 35/35, with the track key confirmed in DB 12 (TTL ~10 min).
6. **Runs**: tsc exit 0; eslint clean; prettier clean on A05 files (prettier reformatted A05 files incl. checkout/cart.adapter.ts, no logic change); unit `npx jest src/modules/{orders,checkout,payments,shipping,tax}` 71 passed + 2 skipped (live-Redis block, opt-in); e2e `orders.e2e-spec.ts` 35/35 (memory path and Redis DB 12 path); `sslcommerz-live.e2e-spec.ts` skipped (no credentials, not run).

Still open: real SSLCommerz sandbox run (owner credentials in backend/.env) + manual hosted-page payment via tunnel; product routing of card/bKash/Nagad (owner decision, unchanged); A08 must send `paymentMethod: "sslcommerz"` once routing is decided; A08 storefront track page should read `total` from POST /orders/track.

## Earlier verified state (before this session)
- `cd backend && npx tsc --noEmit -p tsconfig.json`: 0 errors in A05 files. The only remaining errors are in A03's `src/modules/auth/auth-utils.spec.ts` (A03 is mid-edit).
- `npx eslint src/modules/{orders,checkout,payments,shipping,tax} test/orders.e2e-spec.ts test/sslcommerz-live.e2e-spec.ts`: clean.
- Unit: `npx jest src/modules/{orders,checkout,payments,shipping,tax}`: 69/69 pass, including the SSLCommerz provider with mocked HTTP and the Redis track limiter.
- e2e: `DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a05 npx jest --config test/jest-e2e.config.cjs --runInBand test/orders.e2e-spec.ts`: 35/35 pass, including 8 SSLCommerz tests against an in-test fake gateway.
- `test/sslcommerz-live.e2e-spec.ts`: skips (2 skipped) because there are no credentials and SSLCOMMERZ_LIVE_SANDBOX is unset. It has never run against the real sandbox.

## Done this session (all complete, not half-written)
1. Follow-up from TL:
   - `OrderItem.campaignId` is stored (`orders.service.ts`, item create) and passed on restock (`stockLines()`), so flash-sale `soldCount` is given back on cancel (e2e verified).
   - Order creation is blocked with 422 `CART_INVALID` when A04's cart has issues. `CheckoutCart.issues` is filled from `cart.adapter.ts`, which uses `requestedQuantity`; lines with quantity 0 are never passed on (e2e verified).
2. D11 Redis: the track-order limiter is `orders/track-limiter.ts`, owned by A05.
   - It uses A01's `RedisService` client when its status is "ready" (atomic INCR + PEXPIRE Lua script, hashed keys) and falls back to memory otherwise.
   - It is wired in `orders.controller.ts`. It no longer depends on A03's `FixedWindowLimiter`, whose API kept changing.
   - Verified: unit tests with a mocked Redis client, e2e on the memory path. **Not verified against a real Redis** (REDIS_URL was not set in the test env).
3. D12 SSLCommerz sandbox: implemented and tested with mocks/fakes only.
   - **Provider:** `payments/providers/sslcommerz.provider.ts`.
     - Endpoints come from the official sslcommerz/SSLCommerz-NodeJS library; developer.sslcommerz.com returned 403 to automated fetches.
     - Session init POST to `/gwprocess/v4/api.php`.
     - Validation GET to `/validator/api/validationserverAPI.php`.
     - Transaction query, refund and refund query go to `/validator/api/merchantTransIDvalidationAPI.php`.
     - IPN `verify_sign` (md5) is checked when present.
     - PAID only via the validation API: VALID/VALIDATED, matching tran_id, BDT, and an amount equal to the payment (checked by the service).
     - `risk_level=1` puts the payment on hold as AUTHORIZED. Staff accept it with `POST /admin/payments/:id/reconcile {acceptRisk:true}`, which re-validates first.
     - Refunds are PENDING until the refund query says refunded; reconcile refreshes them.
     - Live host is refused unless `SSLCOMMERZ_SANDBOX=false` and `SSLCOMMERZ_ALLOW_LIVE=true`.
     - Errors never contain URLs, so `store_passwd` cannot leak into them.
   - **Disabled stub:** removed from `disabled.providers.ts`; `payments.module.ts` is rewired.
   - **Interface (`payment-provider.ts`):** verifyWebhook may be async; meta, eventId, acceptRisk, attempt/address/itemCount, `refundStatus?` and `refund` with providerData were added.
   - **Service (`payments.service.ts`):**
     - Payment lookup is now provider-reference authoritative: a mismatched `value_a`/paymentId is refused. This is a security fix: a genuine cheap transaction can no longer be replayed against another payment.
     - Provider facts (valId, bankTranId, riskLevel) are merged into `Payment.providerData`.
     - Status-fetch results are stored as idempotent PaymentEvents with the same id as the IPN (`val:<val_id>`).
     - New `confirmSslcommerzReturn`, `refreshPendingRefunds` and `finalizeRefund`.
     - Gateway errors on initiate return 502 `PAYMENT_PROVIDER_ERROR`.
     - Provider unreachable during IPN confirmation returns 503 (the provider retries) instead of being recorded as a forgery.
   - **Browser return:** `POST /payments/sslcommerz/return/:outcome` with `@Public()` + `@CrossSiteCallback()` (TL-approved, this route only). It reads only `tran_id`/`val_id`, then 303-redirects to `${APP_URL}/checkout/success?order=`, or to `/track-order` for an unknown tran_id.
   - **Admin reconcile:** accepts the body `{acceptRisk?: boolean}`.
   - **Tests:** forged-return and forged-IPN e2e tests pass: unknown tran_id, body status ignored, wrong amount, wrong currency, another transaction's val_id, value_a pointing at another payment, bad verify_sign.

## NOT done / half-done (as of the earlier stop; docs, .env.example and Redis items are now DONE, see the session block above)
- **Docs not yet updated for SSLCommerz / Redis / campaignId:**
  - `engineering/PAYMENTS.md` still describes SSLCommerz as a disabled adapter. It needs a new SSLCommerz section:
    - flow, env vars, endpoints;
    - IPN needs a public URL (tunnel) in local dev, while the return + payment-status polling path works without it;
    - risk hold, refunds, the live switch;
    - the provider-reference-authoritative rule.
  - `engineering/contracts/api-orders.md`: add the return route, `acceptRisk`, `CART_INVALID` from cart issues, `PAYMENT_PROVIDER_ERROR` 502, and update "Known limits" (Redis limiter done, campaignId done).
- **`.env.example` request to A01 not yet filed** for: `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_SANDBOX=true`, `SSLCOMMERZ_ALLOW_LIVE=false`, `PAYMENT_CALLBACK_BASE_URL`.
- **Real SSLCommerz sandbox never exercised:** the owner must put sandbox credentials in `backend/.env`, then run `SSLCOMMERZ_LIVE_SANDBOX=1 npx jest --config test/jest-e2e.config.cjs test/sslcommerz-live.e2e-spec.ts`. A manual browser payment on the hosted page plus a tunnel for the IPN is still needed for a full end-to-end check.
- **Storefront mapping is a business decision:** the UI's "card/bkash/nagad" choices map to disabled STRIPE/BKASH/NAGAD. The storefront (A08) must send `paymentMethod: "sslcommerz"` to use SSLCommerz, which covers cards and MFS.
- No DB, schema or migration changes are pending from A05. No half-written code: every file above compiles and is covered by passing tests.

## Next steps (in order, when resumed)
1. Update PAYMENTS.md and api-orders.md (items above).
2. Append the `.env.example` request (A01) to DECISION_LOG Requests.
3. With credentials: run the live sandbox spec; do a manual hosted-page payment through a tunnel (`PAYMENT_CALLBACK_BASE_URL` = tunnel URL) and confirm IPN, return and refund.
4. Optional: run `test/orders.e2e-spec.ts` with `REDIS_URL` set to the TL's kb-redis to verify the Redis limiter path.

## Defect fix 2026-12-23 (A11 live demo): every real SSLCommerz sandbox IPN rejected "verify_sign mismatch"
- **Cause**: `checkVerifySign` signed every key listed in `verify_key`, using `k=` for keys absent from the POST. The official PHP library (`SslCommerzNotification::SSLCOMMERZ_hash_verify`) signs only the listed keys that are present (`isset`). Real sandbox IPNs list `value_c`/`value_d` (we send only `value_a`/`value_b`), so every real hash differed. A11's self-signed probe passed because it used our own scheme. The body parsing (rawBody, URLSearchParams, '+' as space) was correct and is unchanged.
- **Fix** (`backend/src/modules/payments/providers/sslcommerz.provider.ts`): skip absent keys, keep present empty values, trim the key list, compare case-insensitively.
- **Diagnostics**: on a mismatch the error, stored as `PaymentEvent.processingError` and logged, lists only key names: `verify_key=[...]`, `missing=[...]` (listed but not in the body), `unsigned=[...]` (in the body but not signed). No values, no password.
- **Tests**: hand-built PHP-rule vector with a fixed md5. It covers absent `value_c`/`value_d`, a present empty `value_b`, the '+' date, an uppercase sign, a tampered signed field, an unsigned field, and a wrong password. A diagnostics test checks that no values leak. The old code fails the vector.
- **Runs**: unit (orders, checkout, payments, shipping, tax) 73 passed and 2 skipped (opt-in live Redis); orders e2e 35/35; live sandbox spec 2/2. Inside jest, `process.loadEnvFile` does not reach the sandboxed env, so run the live spec with the env exported from a parent process. tsc 0, eslint and prettier clean.
- **Redeploy needed**: A11 must rebuild the kroybela-live API image. A05 did not touch it.
- **Request filed**: DECISION_LOG A05 -> A06 for the admin reconcile and accept-risk buttons.

## FS-005 fix 2026-12-23 (sandbox page CSP in WebKit over http)
- `payments.controller.ts`: the sandbox HTML page now sends its own `Content-Security-Policy` (`sandboxPageCsp`), which replaces helmet's for that response only. It is `default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`, plus `upgrade-insecure-requests` only when the request is https (`req.secure` / proxy protocol). All other API responses keep helmet's defaults; the e2e test checks `/payments/methods` still has `upgrade-insecure-requests`. `Referrer-Policy: strict-origin` is unchanged.
- Tests: new `payments.controller.spec.ts` (4 tests: http/https branches and strictness); the orders e2e checks the page headers. Unit 77 passed, 2 skipped; orders e2e 35/35; tsc 0; eslint and prettier clean.
- A09 may now remove the webkit fixme on J-PAY-01/02 and close FS-005 in DEFECTS.md, after the image is rebuilt. A11 must redeploy for the live demo.

## IPN fix round 2 (2026-12-23, after the A11 redeploy: still "verify_sign mismatch"; diagnostic missing=[tran_date], unsigned=[verify_sign_sha2])
- **Official libraries checked**: the PHP `SslCommerzNotification` (isset check active, md5, raw values) and Python `sslcommerz-lib` (md5; a missing key raises). Neither reads `verify_sign_sha2`, and our primary scheme already matched them. The real cause is still unknown: the listed `tran_date` missing from the body is suspicious.
- **Tolerant check** (`matchVerifySign`): md5 present-only (official), md5 with missing keys as empty, and `verify_sign_sha2` sha256 with password md5 or sha256. All need the store password. The matched scheme is stored in `payload.signScheme`.
- **Sandbox-only raw body**: `payload.sandboxRawBody` (16 KB cap) on the rejected event, only when the sandbox host is configured. Never in live mode.
- **Safety net** (`PaymentsService.settleAfterRejectedIpn`): after a rejected SSLCommerz IPN, our own tran_id is used only to look up a PENDING payment. The server then runs the transaction query and validation API (the same path as the return route), at most once per tran_id per minute per instance, and never for an unknown or non-PENDING tran_id. The caller still gets 400.
- **Docs**: PAYMENTS.md has a new section, "IPN signature: security notes".
- **Tests**: unit 80 passed, 2 skipped; orders e2e 37/37 (2 new: forged IPN settles from the gateway's own answer, raw body kept in sandbox, throttling); live sandbox spec 2/2; tsc 0; eslint and prettier clean.
- **For A11**: redeploy the API, re-run the IPN-only test, then read `payload.sandboxRawBody` and `payload.signScheme` on the newest SSLCOMMERZ payment events. Even if the signature still fails, the order should now become PAID within the same IPN request.

## IPN fix round 3 (2026-12-23): real scheme found by offline replay
- **Method**: read the newest rejected event's `payload.sandboxRawBody` from the live DB (SELECT only, into the scratchpad) and the validation answer stored for the same tran_id. Replayed it locally with the password from `backend/.env`, printing only variant names. The scratchpad copies were deleted afterwards.
- **Result**: there are no undocumented variants. The scheme is the official one: md5 with store_passwd = md5(pw) for `verify_sign`, and sha256 with store_passwd = sha256(pw) for `verify_sign_sha2`. The gateway also signs `tran_date`, which is NOT in the IPN body we receive. With `tran_date` from the validation API both signatures match; a wrong tran_date or password fails.
- **Implemented**: `matchVerifySign(fields, pw, fill)` accepts only the two confirmed schemes (the round-2 guesses are removed). `verifyWebhook` takes the missing listed keys from the validation answer it requests anyway for VALID IPNs, then checks again. `payload.signScheme` records e.g. `sha256+filled:tran_date`. The new code verifies the real body offline.
- **Kept**: the safety net (settleAfterRejectedIpn) and the sandbox-only raw body capture.
- **Tests**: synthetic body signed the real way (no real ids); unit 80 passed, 2 skipped; orders e2e 37/37; live sandbox spec 2/2; tsc 0; eslint and prettier clean.
- **Open**: why `tran_date` is missing from the body (gateway behaviour or the proxy path) is unknown. It doesn't matter for verification now.

## Features v2 (#17 / #18 / #19), PAUSED on owner request (2026-12-23). Resume point
Everything compiles (tsc 0); eslint clean on orders and mail. No A05 process is running. `sslcommerz.provider.ts` was not touched in this round. kb_a05 now has A14's migration `20261223150349_features_v2_commerce` applied (`migrate deploy`), and `prisma generate` was re-run from the current schema.

- **#17 customer cancel: DONE in code; e2e passing.**
  - `POST /me/orders/:n/cancel` is now `@OptionalAuth`: owner session or guest `X-Order-Token`. Anyone else gets 404.
  - Customers may cancel only from PENDING_PAYMENT or CONFIRMED (`isOrderCancellableByCustomer`); otherwise 409 `INVALID_STATUS_TRANSITION` with a Bengali "contact support" message. The check runs inside the row lock. A payment held AUTHORIZED gives 409 `PAYMENT_UNDER_REVIEW`.
  - The existing cancel transaction is reused: restock, coupon release, open payments cancelled, a full refund for a paid payment through the existing refund flow (executed after commit; FAILED is kept for staff and the mail then says staff will arrange it).
  - A Bengali "order-cancelled" mail goes to the outbox.
  - `OrderView.cancellable` now follows the customer rule (it was the staff rule before).
- **#18 invoice: DONE in code; e2e passing.**
  - Routes: `GET /me/orders/:n/invoice` (owner or token) and `GET /admin/orders/:n/invoice` (`orders:read`), both sent with `Cache-Control: private, no-store`.
  - `InvoiceView` contains: shop (from business_settings storeName, storeNameEn, contactPhone, contactEmail, address), customer, addresses, lines, totals, `amountDue` (0 when paid or cancelled), `amountInWordsBn`, `amountDueInWordsBn`, `trackingUrl` (`${APP_URL}/track-order?order=`) and Bengali payment labels.
  - The Bangla words helper is `domain/bangla-words.ts`, with 20 unit tests.
- **#19 risk flags: code DONE; unit tests 6/6; the e2e test is HALF-DONE (failing).**
  - `order-risk.ts` holds the pure `computeRiskFlags` and `OrderRiskService.flagsFor`: 5 queries per page, no N+1, using the existing customerPhone index.
  - The flags are wired into the admin list (`riskFlags` on each item) and into the detail.
  - The threshold is the business_settings key `highValueOrderThreshold` (number or numeric string), default 10000.
  - **Failing e2e:** "#19 risk flags…" fails at the third order: `place(...).expect(201)` returns non-201. The most likely cause is the test's `shipping: { addressLine: "ঢাকা" }`, which is too short for the CreateOrderDto validation. Fix in the TEST: use an address that passes the DTO but still trips ADDRESS_INCOMPLETE (e.g. a 10+ character single word), or set the address directly in the DB. Then re-run.
- **Files touched (all A05 except where noted):**
  - `backend/src/modules/orders/{orders.service.ts, orders.controller.ts, orders-admin.service.ts, orders.module.ts, order-view.ts, order-invoice.ts (new), order-risk.ts (new), order-risk.spec.ts (new), domain/order-state-machine.ts, domain/bangla-words.ts (new), domain/bangla-words.spec.ts (new)}`
  - `backend/test/orders.e2e-spec.ts` (new describe block "features v2")
  - SHARED: `backend/src/modules/mail/templates.ts` (A03): additive "order-cancelled" template. **Not yet logged in SHARED_EDITS.**
- **Next steps, in order:**
  1. Fix the #19 e2e address (above) and run unit tests plus the full orders e2e.
  2. Log the templates.ts edit in SHARED_EDITS.
  3. DECISION_LOG requests: to A06, add setting `highValueOrderThreshold` (number, default 10000) to the settings registry and admin UI, and show `riskFlags` on the order list and detail; to A08 and A06, invoice/cancel UI against the contract.
  4. Update `engineering/contracts/api-orders.md` (cancel by token, the customer status rule, `PAYMENT_UNDER_REVIEW`, the invoice routes and view, `riskFlags`).
  5. FEATURES_V2.md "Changes": `riskFlags` items also carry an optional `count`; the invoice adds `amountDue` and `amountDueInWordsBn`; customer cancel is refused (409 `PAYMENT_UNDER_REVIEW`) while a payment is AUTHORIZED.

## Features v2 resumed (2026-12-24): #17 / #18 / #19 closed
- **#19 e2e fixed in the TEST, not the assertion.** The address `"ঢাকা"` (4 chars) failed the CreateOrderDto minimum of 10 characters, so `place()` returned 400. The test now uses the 10+ character single word `অসম্পূর্ণঠিকানা`, which passes the DTO and trips `ADDRESS_INCOMPLETE`. Code unchanged.
- **Runs:** `prisma generate` in the worktree (src/generated was missing); `tsc --noEmit` exit 0; eslint clean on A05 areas and the e2e file; unit `npx jest src/modules/{orders,checkout,payments,shipping,tax}` 106 passed, 2 skipped (live-Redis opt-in); orders e2e 42/42 including #17, #18 and #19.
- **Docs:** `engineering/contracts/api-orders.md` has the customer cancel by token and its 409s, the invoice routes and view, risk flags, `PAYMENT_UNDER_REVIEW`, and known limits.
- **.env.example:** SSLCOMMERZ keys and PAYMENT_CALLBACK_BASE_URL already present (sandbox true, allow-live false). No edit needed.
- **Logged:** SHARED_EDITS (A03 `mail/templates.ts`, `order-cancelled`). DECISION_LOG requests to A06 (highValueOrderThreshold setting, riskFlags UI, invoice/cancel buttons) and to A08 (customer cancel and invoice UI).
- **Still open:** the threshold setting is not in the A06 settings screen yet; the A08 cancel/invoice UI is not built yet.
