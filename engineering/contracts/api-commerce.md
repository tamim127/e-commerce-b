# Commerce API (Agent 04): catalogue, media, inventory, cart, wishlist, reviews, promotions

Base `/api/v1` (except `GET /media/:file`). Conventions per `engineering/API_CONTRACTS.md`: money = Taka JSON numbers (max 2 decimals), errors `{ code, message, fieldErrors?, details?, requestId }`, lists `{ items, total, page, pageSize }`. Swagger: `/api/docs`.
Code: `backend/src/modules/{catalog,media,inventory,cart,wishlist,reviews,promotions}`; registered through `CommerceModule` (`modules/catalog/commerce.module.ts`).

## Public catalogue (`@Public`, `Cache-Control: public, max-age=60, stale-while-revalidate=300`)

| Route | Notes |
|---|---|
| `GET /products` | `q`, `category` (slug or id, includes descendants), `brand` (slug or id, repeatable/comma), `minPrice`, `maxPrice` (Taka), `minRating`, `inStock`, `featured`, `onSale`, `attr_<key>=<value>` (repeatable; AND across keys, OR within a key; matches attributes and variant options), `sort=relevance|popular|newest|rating|price-asc|price-desc`, `page`, `pageSize` (≤100, default 20), `facets=false` to skip facets. Returns `{ items: Product[], total, page, pageSize, facets: { brands[{id,slug,name,count}], priceRange{min,max}, attributes[{key,label,values[{value,label,count}]}] } }`. Facets are computed over the base set (q + category), not the active filters, like the storefront. |
| `GET /products/slugs` | `{ items: string[] }` (published only) |
| `GET /products/:slug` | Product (published + active category only, else 404) |
| `GET /products/:slug/related?limit=5` | `{ items }` same category family, best rated first |
| `GET /categories[?flat=true]` | `{ items }` tree (`children`) or flat; active only; `productCount` rolled up to ancestors |
| `GET /categories/:slug` | category + `parent`, `children`, `breadcrumbs` |
| `GET /brands` | `{ items: [{id,slug,name,description,logo,isFeatured,productCount}] }` |
| `GET /search/suggestions?q=` | `{ products[{id,slug,name,image,price,compareAtPrice}] (6), categories[{slug,name}] (4), brands[{slug,name}] (4) }` |
| `GET /campaigns/active` | `{ flashSale: {id,name,title,subtitle,startsAt,endsAt,products: Product[]} | null, banners[{id,type,title,subtitle,image,href,startsAt,endsAt}], serverTime }` (max-age 30) |
| `GET /products/:slug/reviews?sort=newest|highest|lowest` | approved reviews + `summary {average,count,distribution{"1".."5"}}` |

**Product** mirrors `src/types/index.ts`: `id, slug, name (Bengali), nameEn, description, categoryId, category{id,slug,name}, brandId, brandSlug, brandName, images[], imageAlts[], price, compareAtPrice?, listPrice, stock, inStock, rating, reviewsCount, soldCount, attributes[{key,label,value,unit?}], variantOptions[{key,label,values,swatches?}], variants[{id,sku,options,label,price,compareAtPrice?,listPrice,stock,image?}], tags, isFeatured, isActive, createdAt, publishedAt, deliveryDays, flashSale{campaignId,endsAt}|null`.
- `price` is the **effective** price (an active flash sale applied); `compareAtPrice` is the strike-through (list price during a sale, else the stored compare-at when higher); `listPrice` is the pre-campaign price.
- With variants, `price` = cheapest in-stock variant's effective price ("from"), `stock` = sum of active variants.
- Search: case-insensitive substring over name, English name, brand name, tags and SKUs (`ILIKE`, wildcards escaped; A02's trigram index helps). Relevance = name matches first, then other matches; each group by featured, sold count, newest. Price filters/sorts use the stored list price (`products.price`, kept equal to the lowest active variant price by the admin API).

## Admin (session + permission; every mutation writes `AuditService.record` in the same transaction)

| Route | Permission |
|---|---|
| `GET /admin/products` (`q,status,categoryId,brandId,featured,deleted,sort,page,pageSize`), `GET /admin/products/:id` | `products:read` |
| `POST /admin/products` (always DRAFT), `PATCH /admin/products/:id`, `DELETE /admin/products/:id` (soft), `POST /:id/restore` | `products:write` |
| `POST /admin/products/:id/publish` / `unpublish` (DRAFT) / `archive` | `products:publish` |
| `GET /admin/categories`, `GET /admin/categories/:id`, `GET /admin/brands`, `GET /admin/brands/:id` | `products:read` |
| `POST/PATCH/DELETE /admin/categories[/:id]`, `POST/PATCH/DELETE /admin/brands[/:id]` | `categories:write` |
| `POST /admin/media` (multipart `file`, optional `alt`), `GET /admin/media`, `DELETE /admin/media/:id` | `media:write` |
| `GET /admin/inventory` (`q, lowStock, threshold, page`), `GET /admin/inventory/low-stock`, `GET /admin/inventory/movements` (`productId, variantId, reason, reference`) | `inventory:read` |
| `POST /admin/inventory/adjust` `{productId, variantId?, delta | setTo, reason: ADJUSTMENT|RESTOCK|DAMAGE|RETURN, note?}` | `inventory:write` |
| `/admin/coupons` CRUD (`q,isActive`) | `coupons:write` |
| `/admin/campaigns` CRUD (`type,state=running|upcoming|ended`) | `campaigns:write` |
| `GET /admin/reviews` (`status,productId,rating,q`), `PATCH /admin/reviews/:id {status: PENDING|APPROVED|REJECTED, moderationNote?}` | `reviews:moderate` |

Product payload (create; all optional on PATCH): `slug, name, nameEn?, description?, categoryId, brandId?, sku?, price, compareAtPrice?, stock? (create only, products without variants), lowStockThreshold?, isFeatured?, tags?, deliveryDays?, weightGrams?, seoTitle?, seoDescription?, variantOptions?[{key,label,values,swatches?}], variants?[{id?, sku, options, label?, price, compareAtPrice?, stock? (new variants only), image?, isActive?}], images?[{url,alt?,mediaAssetId?}], attributes?[{key,label,value,valueType?,unit?}]`.
Rules: variant options must match the declared axes and values, unique SKUs and combinations, compare-at > price, attribute keys unique; `variants/images/attributes` on PATCH replace the set, omitted variants are deactivated (never deleted); **stock changes only through `/admin/inventory/adjust`** (400 otherwise). Publishing requires an image, an active variant when options exist, price > 0 otherwise, and an active category (422 `UNPROCESSABLE` with `fieldErrors`). New products get `lowStockThreshold` from the `lowStockThreshold` business setting (A06), default **5**.
Categories: slug `^[a-z0-9]+(-[a-z0-9]+)*$`; a parent that would create a cycle → 400; delete with children/products → 409 (deactivate instead). Brands delete with products → 409. Unique slugs → 409 `CONFLICT` with `fieldErrors.slug`.

Coupons: `code` (stored upper-case, `[A-Z0-9_-]{3,40}`), `type PERCENT (value 0-100] | FIXED (Taka) | FREE_SHIPPING (value 0)`, `minSubtotal`, `maxDiscount`, `startsAt`, `expiresAt`, `usageLimit` (global), `perUserLimit` (requires login), `isActive`. Delete with redemptions → 409 (deactivate instead).
Campaigns: `type FLASH_SALE|BANNER, name, slug?, title?, subtitle?, imageUrl?, linkUrl? (relative path or https), startsAt < endsAt, isActive, position, products?[{productId, variantId?, salePrice | discountPercent, stockLimit?}]` (sale price must be below the current list price; percent is converted on save). A product-wide rule applies to every variant (capped at each variant's price); a variant rule beats it; `stockLimit` stops the sale price once `soldCount` reaches it.

## Media

`POST /admin/media` accepts JPEG/PNG/WebP detected by **magic bytes** (Content-Type and extension ignored), max 5 MB (413 `PAYLOAD_TOO_LARGE`), else 415 `UNSUPPORTED_MEDIA_TYPE`; stored as `<32 random hex>.<ext>` → `{ id, url: "/media/<name>", mimeType, sizeBytes, alt, ... }`. `GET /media/:file` (no `/api/v1` prefix, public) only serves generated names (no traversal), with the real `Content-Type`, `Cache-Control: public, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`, `CSP: default-src 'none'; sandbox`. Storage is behind the `MediaStorage` interface (`media/media-storage.ts`, `LocalDiskMediaStorage` now; an S3-compatible class only needs `save/open/remove`). Deleting an asset still referenced (product image, variant, category, brand, campaign) → 409.

## Cart (`@OptionalAuth`, `Cache-Control: no-store`)

`GET /cart`; `POST /cart/items {productId, variantId?, quantity 1..10}` (200); `PATCH /cart/items/:itemId {quantity}`; `DELETE /cart/items/:itemId`; `DELETE /cart`; `POST /cart/coupon {code}` (422 `COUPON_INVALID` with Bengali message); `DELETE /cart/coupon`; `POST /cart/merge` (session required).
Guests get httpOnly `kb_cart` (32 random bytes base64url; only its SHA-256 is stored; SameSite=Lax; Secure in production; 30-day sliding expiry, `CART_TTL_DAYS`). Signed-in users have one ACTIVE cart. **On every login/register the guest cart is merged** (A03 `AuthEventsService.onLogin`): quantities of the same product+variant add up (capped at 10), the user's coupon wins, the guest cart becomes `MERGED` and the cookie is cleared.
Response: `{ id, lines[{ id, productId, variantId, product: Product, variant, quantity (requested), availableQuantity, stock, maxQuantity, unitPrice, compareAtPrice?, listPrice, lineTotal, available, issue: UNAVAILABLE|VARIANT_REQUIRED|OUT_OF_STOCK|QUANTITY_REDUCED|null, issueMessage }], itemCount, subtotal, discount, total, freeShipping, coupon{code,description,type,value,discount,freeShipping}|null, couponError, hasIssues, maxLineQuantity }`. Prices are always recomputed on the server; extra body fields (e.g. `unitPrice`) are rejected (400). Errors: no variant for a variant product 400; unknown/unpublished product 404; zero stock 409 `OUT_OF_STOCK`; quantities above stock are capped. Shipping is not in the cart total (checkout quotes it).

## Wishlist (session)

`GET /me/wishlist` → `{ items[{productId, addedAt, product: Product|null}], total }` (product null if no longer published); `PUT /me/wishlist/:productId` (idempotent, 404 for unpublished); `DELETE /me/wishlist/:productId` (204). Max 200 items.

## Reviews

`POST /products/:slug/reviews {rating 1-5, title?, comment 10..4000}` (session): allowed only if the user has an order with status `DELIVERED` containing the product (403 `REVIEW_NOT_ALLOWED`); one per user per product (409 `REVIEW_EXISTS`); created `PENDING`, `verifiedPurchase: true`, `authorName` = account name. `GET /products/:slug/reviews/eligibility` → `{ eligible, reason: NOT_PURCHASED|ALREADY_REVIEWED|null, review }`. Moderation recomputes `products.rating_avg`/`reviews_count` from APPROVED reviews in the same transaction (row-locked). Note: imported demo ratings are replaced by the real aggregate on the first moderation of that product.

## Service contracts for other modules (import the module, inject the service)

- `InventoryModule` → `InventoryService.decrementForOrder(tx, lines: {productId, variantId|null, quantity, campaignId?}[], ref: {type?: "order", id: orderNumber, actorId?, note?})`: inside the caller's transaction; conditional `UPDATE ... WHERE stock + delta >= 0` per line (rows locked in a stable order); on any shortage throws `AppError(409, "OUT_OF_STOCK", ..., { details: { lines: [{productId, variantId, requested, available}] } })` so the caller's transaction rolls back. Writes `ORDER` movements, increments `soldCount` (and campaign `soldCount` when `campaignId` is given). Lines for a product with variants but no `variantId` fail as out of stock. `restockForOrder(tx, lines, {id, reason?: "ORDER_CANCELLED"|"RETURN", ...})` is the inverse. `lowStock(limit, threshold?)` for dashboards.
- `CartModule` → `CartService.getForRequest(req, db?)` returns `ResolvedCart { cartId, userId, lines[{id, productId, variantId, quantity (purchasable), requestedQuantity, unitPricePaisa, listPricePaisa, compareAtPricePaisa, lineTotalPaisa, available, issue, campaignId, productName, productSlug, sku, variantLabel, options, imageUrl}], itemCount, subtotalPaisa, discountPaisa, freeShipping, coupon{id,code,type}|null, couponEvaluation, hasIssues }` (integer paisa). `clear(cartId, tx?)` empties items and coupon.
- `PromotionsModule` → `CouponService.evaluate(lines[{productId, variantId, quantity, unitPricePaisa?}], code, userId?, db?)` → `{ok:true, coupon, discountPaisa, freeShipping} | {ok:false, reason, message}` (never throws); `CouponService.redeem(tx, {couponId, orderId, userId?, amountPaisa})` atomically increments `usedCount` (global limit) and re-checks the per-user limit, writes `CouponRedemption`, throws 422 `COUPON_INVALID`; `releaseForOrder(tx, orderId)` gives the usage back. `PricingService.effectiveUnitPrice(product, variant, at?, db?)` → `{unitPrice, listPrice, compareAtPrice, campaignId, saleEndsAt}` in paisa; `rulesFor(productIds, at, db)` + `price(rules, product, variant, at)` for batches.

## Storefront freshness (BUG-042) — for A08

After product/category/brand/campaign/review-moderation changes the API calls (best effort, not awaited, 3 s timeout, logged; never blocks the write):
`POST $STOREFRONT_REVALIDATE_URL` with header `x-revalidate-secret: $STOREFRONT_REVALIDATE_SECRET` and JSON `{ "tags": [...], "reason": "product.update" }`. Tags: `products`, `product:<slug>`, `categories`, `category:<slug>`, `brands`, `campaigns`, `reviews:<slug>`. The Next route should compare the secret in constant time and call `revalidateTag` for each tag. Disabled when either variable is unset.

## Environment (module config `commerce`, `modules/catalog/commerce.config.ts`)

| Key | Default | Meaning |
|---|---|---|
| `MEDIA_ROOT` | `<cwd>/uploads` (i.e. `backend/uploads`, git-ignored) | local media directory |
| `STOREFRONT_REVALIDATE_URL` | unset | Next revalidation endpoint (http/https) |
| `STOREFRONT_REVALIDATE_SECRET` | unset | shared secret, ≥16 chars |
| `CART_TTL_DAYS` | 30 | guest cart cookie/expiry |
| `COOKIE_SECURE` | true in production | `kb_cart` Secure flag (same key as core) |

## Features v2 (Agent 14, commerce backend)

Money is Taka. Errors keep the `{ code, message, fieldErrors?, details?, requestId }` shape.

- `GET /me/coupons` (session): `{ items: [{ code, title, type, value, minSubtotal, maxDiscount, endsAt, applicable, reason?, estimatedDiscount }] }` for the customer's cart. Public coupons only; USER_LIMIT_REACHED and FIRST_ORDER_ONLY are left out. `title` is the coupon description (or the code).
- `GET /cart/coupons/best` (guest or session, cart cookie): `{ code, estimatedDiscount }`, or `{ code: null, estimatedDiscount: 0 }`. Largest applicable discount above 0; ties by code.
- `GET /deals/today` (public, `Cache-Control: public, max-age=30`): `{ product, dealPrice, regularPrice, startsAt, endsAt, stockLeft, serverTime }` or the JSON literal `null`. `dealPrice` is the price the server charges now; `stockLeft` is `null` without a cap.
- `GET /admin/deals/today` (`campaigns:write`): `{ deal }` (admin campaign DTO, or `null`). `PUT /admin/deals/today` (`campaigns:write`, audited) body `{ productId, variantId?, dealPrice, stockLimit?, endsAt? }`; deactivates the running or upcoming deals; default end = end of today (Asia/Dhaka). `DELETE /admin/deals/today` ends the running deals (204).
- `GET /products/:slug/bought-together` (public): `{ items: ProductDto[] }`, at most 3, in stock and public. Co-purchases from orders CONFIRMED, PROCESSING, SHIPPED, DELIVERED or with payment PAID; then the most sold products of the same category.
- `POST /products/:productId/stock-alerts` body `{ variantId?, email? }` (202, idempotent; 10 per 10 min per IP; guests send `email`, signed-in customers use the account email; 409 `IN_STOCK` when the target can be bought now). `GET /me/stock-alerts`, `DELETE /me/stock-alerts/:id` (204). `GET /admin/stock-alerts` (`products:read`, filters `status`, `productId`, paged).
- A restock (stock from 0 to above 0, in adjust, order cancellation/return restock, or a new variant with stock) claims the matching PENDING alerts inside the same transaction and queues one `back-in-stock` mail each (outbox).
- `GET /admin/carts/abandoned?olderThanMinutes=60&page&pageSize` (`customers:read`): `{ items: [{ cartId, customer: { name, email, phone } | null, itemCount, subtotal, updatedAt }], total, page, pageSize }`. Active carts with items whose cart and every line are idle for at least N minutes; guest carts have `customer: null`.
- WELCOME10 (10% off, min 500, max discount 200, first order only, 365 days) is created by `seedReference` only when absent. `seed-dev` calls `seedReference`, so it gets the same coupon.

## Verification

- Unit: `cd backend && npx jest --config jest.config.cjs src/modules/{promotions,cart,catalog,media,inventory}` → 6 suites, 57 tests (pricing, coupon rules, cart totals/merge, search/tree/facets helpers, product validation, image sniffing).
- e2e: `DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a04 npx jest --config test/jest-e2e.config.cjs --runInBand test/commerce.e2e-spec.ts` → 15 tests: catalogue filters/sort/pagination/facets, drafts hidden, admin CRUD with 401/403, validation and publish rules, category cycles, media magic bytes/415/413/serving headers, inventory ledger + no negative stock, concurrent sale of the last unit (1 of 3 succeeds), restock, flash-sale pricing, guest cart → login merge, client price rejected, coupon min/limits/per-user/global, wishlist, review eligibility/duplicate/moderation aggregates, audit rows.

## Known limits

- Text search returns at most 5,000 matching ids per query before filtering; facets sample up to 1,000 products. Fine for the expected catalogue size; revisit with full-text search if the catalogue grows past that.
- Guest shoppers cannot use coupons with a per-user limit (login required, by design).
- Sale prices during a campaign do not change the stored list price, so price filters and price sorting use list prices.
