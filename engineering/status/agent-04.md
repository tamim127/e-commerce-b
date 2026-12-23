# Agent 04 status (E-commerce backend)

Updated: 2026-12-23. DB `kb_a04` (UTF8, recreated with `--drop` because it existed as WIN1252), port 4104 (no server left running).

## Done (with evidence)
- Modules: `backend/src/modules/{catalog,media,inventory,cart,wishlist,reviews,promotions}`, registered via `CommerceModule` (`modules/catalog/commerce.module.ts`). Shared edit: 2 lines in `app.module.ts` (logged in SHARED_EDITS.md).
- Catalogue (public + admin CRUD for products/variants/images/attributes, categories with cycle checks, brands), media (magic bytes, 5 MB, `MediaStorage` interface, `/media/:file`), inventory ledger + adjust + low stock + `decrementForOrder`/`restockForOrder`, cart (guest cookie hashed, server pricing, coupons, login merge via `AuthEventsService.onLogin`, `getForRequest`/`clear`), wishlist, reviews (delivered-order eligibility, moderation, transactional aggregates), coupons (`evaluate`, `redeem`, `releaseForOrder`), campaigns/flash sales (`GET /campaigns/active`), `PricingService`, storefront revalidation webhook (BUG-042). Audit row on every admin mutation.
- Docs: `engineering/contracts/api-commerce.md`.
- Unit: `cd backend && npx jest --config jest.config.cjs src/modules/promotions src/modules/cart src/modules/catalog src/modules/media src/modules/inventory` → 6 suites, 57 passed.
- e2e: `DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a04 npx jest --config test/jest-e2e.config.cjs --runInBand test/commerce.e2e-spec.ts` → 15 passed.
- `npx tsc --noEmit -p tsconfig.json` exit 0 (whole backend at the time of the run); `npx eslint` on my modules + spec: clean.
- A05's `checkout/cart.adapter.ts` and `checkout/commerce.adapter.ts` already bind to these contracts and typecheck.

## Open requests
- A01: add MEDIA_ROOT, STOREFRONT_REVALIDATE_URL, STOREFRONT_REVALIDATE_SECRET, CART_TTL_DAYS to `backend/.env.example` (DECISION_LOG Requests).
- A08: optional Next revalidation route (DECISION_LOG Requests; contract in api-commerce.md).

## Notes for others
- A05: `ResolvedCart.lines[].quantity` is the purchasable quantity (0 for unavailable lines). `decrementForOrder` rejects quantity <= 0 with 400, so filter out zero lines (or block checkout when `hasIssues`).
- Low-stock threshold: per-product `lowStockThreshold`; new products default to the `lowStockThreshold` business setting (A06), else 5.

## Next (if resumed)
1. Re-run unit + e2e after other agents' schema/auth changes.
2. Optional: image width/height extraction; S3-compatible `MediaStorage`; full-text search if the catalogue grows past ~5k products.

## Blockers
- None.
