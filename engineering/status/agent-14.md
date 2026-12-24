# Agent 14 (Commerce backend v2): status / resume point

**State: PAUSED 2026-12-23 on owner request (via TL).** Nothing committed. No servers or processes started.
At pause, backend `npm run typecheck` = exit 0; unit tests for promotions, cart and mail = 4 suites, 46 tests passing.
Lint, format:check and e2e have NOT been run yet.

## Databases
- `kb_a14` (UTF8): all 4 migrations applied, including the new one. Not seeded.
- `kb_a14_shadow`: my shadow DB for `prisma migrate dev` (`SHADOW_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/kb_a14_shadow`).
- `npx prisma generate` was run, so `src/generated/prisma` (shared) includes the new models.

## Migration created
`backend/prisma/migrations/20261223150349_features_v2_commerce/migration.sql`. Applied ONLY to kb_a14. Other DBs need `prisma migrate deploy`. It contains:
- enum `StockAlertStatus` (PENDING, NOTIFIED)
- `CampaignType += DAILY_DEAL`
- `coupons.first_order_only` (bool, default false) and `coupons.is_public` (bool, default true). `is_public` was not in the contract: it marks coupons shown in the wallet and used for "best coupon". Default true. Still to be documented in FEATURES_V2 "Changes".
- table `stock_alerts`, with partial unique indexes per (product, variant, email) and (product, email) when variant is null.

## Files touched
- `backend/prisma/schema.prisma` (above)
- `backend/src/modules/promotions/domain/coupon-rules.ts`: `firstOrderOnly`, `priorOrders` in context, rejection `FIRST_ORDER_ONLY`, `couponRejectionMessage()`
- `backend/src/modules/promotions/coupon.service.ts`:
  - `priorOrderCount()`, `priorOrdersForUser()`, `evaluateMany()`, `publicCandidates()`
  - `redeem()` -> `assertFirstOrder()` (advisory locks; matches by account, email or phone; ignores CANCELLED orders)
  - admin DTO, create and update now include `firstOrderOnly` and `isPublic`
- `backend/src/modules/promotions/dto/promotions.dto.ts`: `firstOrderOnly` and `isPublic` on CreateCouponDto
- `backend/src/modules/cart/cart.service.ts`: injects CouponService; `resolve()` and `applyCoupon()` pass `priorOrders`
- `backend/src/modules/mail/templates.ts` (A03 file): new `back-in-stock` template. **Not logged in SHARED_EDITS yet.**
- NEW `backend/src/modules/stock-alerts/`: `domain/stock-alerts.ts`, `dto/stock-alerts.dto.ts`, `stock-alerts.service.ts`, `stock-alerts.controller.ts`, `stock-alerts.module.ts`. **Not registered in any module yet.**

## Per feature
- **#2 first-order coupon: HALF DONE.** Rule is enforced in cart, quote (CouponService.evaluate) and order (redeem). Still to do:
  - seed WELCOME10 (10%, min 500, max 200, firstOrderOnly, 365 days; create only if absent) in `prisma/seed.ts` `seedReference` and in `seed-dev.ts`
  - unit tests in coupon-rules.spec
  - e2e tests
- **#16 back-in-stock: HALF DONE.** Service, controllers and DTOs are written. Still to do:
  - add `StockAlertsModule` to `InventoryModule` imports
  - inject `StockAlertsService` into `InventoryService` and call `onStockChanged(tx, {productId, variantId, before: after - delta, after})` in `adjust()`, `restockForOrder()` and `recordInitial()` (variant)
  - register the module (CommerceModule imports)
  - unit tests (domain) and e2e tests
  - log the templates.ts edit in SHARED_EDITS
- **#15 GET /me/coupons and GET /cart/coupons/best: NOT STARTED.** Helpers are ready (`publicCandidates` and `evaluateMany`). Plan:
  - new controller in the cart module (CartModule already imports PromotionsModule)
  - lines from `CartService.getForRequest`, as CartAdapter builds them
  - leave out coupons rejected with USER_LIMIT_REACHED or FIRST_ORDER_ONLY
  - `best` = the largest discount above 0, otherwise `{code: null, estimatedDiscount: 0}`
- **#14 today's deal: NOT STARTED.** Decision: a deal is a `Campaign` of type `DAILY_DEAL` with one CampaignProduct. `PricingService.rulesFor` already prices every campaign type, so the deal price applies in cart, quote and order with no other change (stockLimit and campaignId restock are reused). Plan:
  - `GET /deals/today` (public; send JSON `null` with `res.json(null)` when there is no deal; also return `serverTime`)
  - `GET|PUT|DELETE /admin/deals/today` with `campaigns:write`, audited. PUT deactivates other running or upcoming deals and revalidates tags.
- **#10 GET /products/:slug/bought-together: NOT STARTED.** Plan:
  - co-purchase SQL over order_items for orders that are CONFIRMED, PROCESSING, SHIPPED or DELIVERED, or have payment PAID
  - fallback: same category ordered by soldCount
  - public products only, in stock, at most 3
- **#19 GET /admin/carts/abandoned: NOT STARTED.** Plan:
  - ACTIVE carts that have items, where max(cart.updatedAt, item.updatedAt) is older than `olderThanMinutes` (default 60)
  - priced through PricingService, paged
  - permission `customers:read`

## Next steps (in order)
1. Do #16 wiring (above), then #15, #14, #10, #19, then the WELCOME10 seeds.
2. Unit and e2e tests: a new `backend/test/commerce-v2.e2e-spec.ts` on kb_a14 with env `THROTTLE_GLOBAL_LIMIT=10000` and `THROTTLE_AUTH_LIMIT=1000`, keeping throttling on to test the 429.
3. Docs:
   - FEATURES_V2 "Changes": `is_public`; admin stock-alerts uses `products:read` (the contract says `catalog:read`, which does not exist); 409 `IN_STOCK` on subscribe; deal = DAILY_DEAL campaign
   - api-commerce.md: add the endpoints
   - SHARED_EDITS: templates.ts, cart.service, inventory, commerce.module
4. Run typecheck, lint, format:check, unit and e2e.

## Resume 2026-12-24: all #2, #10, #14, #15, #16, #19 items done
- #16 back in stock: StockAlertsModule imported by InventoryModule and CommerceModule. InventoryService.adjust, restockForOrder and recordInitial (variant) call onStockChanged in the same transaction. templates.ts logged in SHARED_EDITS.
- #15 wallet and best coupon: `cart/coupon-wallet.service.ts`, `cart/coupon-wallet.controller.ts` (GET /me/coupons, GET /cart/coupons/best).
- #14 today's deal: `promotions/deals.service.ts`, `deals.controller.ts`, `dto/deals.dto.ts`. Admin GET returns `{ deal }`.
- #10 bought together: `catalog/bought-together.service.ts` and controller (co-purchase SQL, then same category by soldCount).
- #19 abandoned carts: `cart/abandoned-carts.service.ts`, `cart/admin-abandoned-carts.controller.ts`, `cart/dto/abandoned-carts.dto.ts`.
- #2 WELCOME10: create-only in `seedReference` (seed-dev calls it, so no separate seed-dev edit).
- Tests: unit (stock-alerts domain, deals calendar, coupon-wallet lines; suites for stock-alerts, promotions, cart, catalog, inventory, mail = 9 suites, 73 tests pass). E2E `test/commerce-v2.e2e-spec.ts` on kb_a14: 16 pass. Existing commerce.e2e and orders.e2e on kb_a14: 57 pass. Typecheck exit 0. ESLint clean on the touched areas. Prettier: new files formatted; the repo's CRLF working-tree copies show prettier `endOfLine` warnings (also on untouched files).
- Docs: engineering/contracts/api-commerce.md (Features v2 section), FEATURES_V2 Changes, SHARED_EDITS.
- Not run: full `npm run lint` and `format:check` over the whole backend; `prisma/seed-dev` itself (needs SEED_DEV_PASSWORD).
- The `backend/.env` file was left as it is (not opened). The e2e runs used DATABASE_URL on the command line.
