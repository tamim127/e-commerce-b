# Agent 05 status (Orders, Checkout, Payments, Shipping, Tax)

DB `kb_a05` (UTF8, migrated `20261223030923_init`, reference seed). Port 4105 (not used: no server started; e2e runs in-process). Updated 2026-12-23.

## Done (verified)
- `cd backend && npx tsc --noEmit -p tsconfig.json` -> 0 errors (whole backend).
- `npx eslint src/modules/{orders,checkout,payments,shipping,tax} test/orders.e2e-spec.ts` -> clean.
- Unit: `npx jest src/modules/{orders,checkout,payments,shipping,tax}` -> 5 suites, 44 tests pass (state machines, paisa totals, shipping rules, tax policy, order number, hashing/masking, HMAC signatures, providers).
- e2e: `DATABASE_URL=.../kb_a05 npx jest --config test/jest-e2e.config.cjs --runInBand test/orders.e2e-spec.ts` -> 25/25 pass, 3 consecutive runs. Uses the REAL A04 cart (cookie), A01 idempotency, A03 guard/login. Covers: guest + customer checkout, server totals ignore client prices / PRICE_CHANGED, last-unit race (exactly one 201), idempotent replay + 409 different body, coupon limit race, cancel restocks, guest-order claim only with verified email, sandbox pay/fail via signed webhook, replayed event = duplicate, forged webhook 400 + recorded, redirect param ignored, retry = new attempt, tracking masked + identical 404 + 429, admin transitions/forbidden transitions/PAYMENT_REQUIRED, COD collection on DELIVERED, refunds (validation, partial, full, provider refund on cancel), reconcile, expire-unpaid, 401/403.
- Modules: `OrdersModule` (imports Checkout -> Shipping, Tax, A04 Cart/Promotions/Inventory; Payments) registered in app.module.ts (SHARED_EDITS logged). Guest-order claim hooked into A03 `AuthEventsService.onLogin`.
- Docs: `engineering/contracts/api-orders.md`, `engineering/PAYMENTS.md` (incl. sandbox page path + button names: A09 request marked DONE).
- Requests filed: SCHEMA_REQUESTS `OrderItem.campaignId`; DECISION_LOG `.env.example` keys (A01), new error codes + `X-Order-Token` (TL). rawBody request was done by A01.

## Not done / open
- CORS `X-Order-Token` header (A01, only for cross-origin clients; same-origin via Next works).
- `expire-unpaid` needs an ops scheduler (endpoint exists).
- Campaign soldCount give-back on cancel waits for `OrderItem.campaignId` (A02).
- Real gateways: adapters are NOT_CONFIGURED placeholders (blocker B2).

## Next (if resumed)
1. When A02 adds `OrderItem.campaignId`: store `l.campaignId` in `orders.service.ts` item create and pass it in `stockLines()` for restock.
2. A08 integration: map `OrderView` to the storefront `Order` (see api-orders.md mapping note); the success page must use `GET /orders/:n` + `/payment-status` with `X-Order-Token`.

## Notes for others
- A pg deprecation warning ("client.query() when the client is already executing a query") appears during e2e; not traced to A05 code (no parallel queries inside our transactions). Worth a look by A01/A04.
