# Database quick reference (A02)

Schema: `backend/prisma/schema.prisma` (source of truth). Version and changelog: `engineering/SCHEMA_READY.md`. Full docs: `engineering/DATABASE_DOCUMENTATION.md`.

## Setup for your own DB

```bash
cd backend
node scripts/db-create.mjs kb_aNN --drop     # once: recreates it as UTF8 (old DBs are WIN1252)
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN npx prisma migrate deploy
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN npx tsx prisma/seed.ts       # roles, permissions, shipping, tax, settings keys
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN SEED_STAFF_PASSWORD=Dev-Only-Staff-2026 SEED_DEV_PASSWORD=Dev-Only-Pass-2026 npx tsx prisma/seed-dev.ts   # demo catalogue + synthetic users (dev only)
```

`kb_test_*` and any other DB: always create with `node scripts/db-create.mjs <name>`.

## Conventions you rely on

- Ids are UUID strings. Money columns are `Prisma.Decimal` (Decimal(12,2), Taka). Convert with `common/money.ts`; never `Number()` arithmetic on money.
- All timestamps are `timestamptz(3)`.
- `User.email`, `NewsletterSubscriber.email` must be written lower-cased and trimmed (CHECK enforces it). `Coupon.code` upper-cased and trimmed (CHECK).
- Phones (`User.phone`, `Address.phone`) must match `^01[3-9]\d{8}$` (CHECK). `OrderAddress.phone` / `Order.customerPhone` are not checked (snapshots) but should be normalised.
- Tokens are stored as SHA-256 hex: `Session.tokenHash`, `EmailVerificationToken.tokenHash`, `PasswordResetToken.tokenHash`, `Cart.guestTokenHash`, `Order.guestAccessTokenHash`, `NewsletterSubscriber.confirmTokenHash`/`unsubscribeTokenHash`.

## Key models and gotchas

| Model | Notes |
|---|---|
| `Product` | `status` DRAFT/ACTIVE/ARCHIVED (storefront shows ACTIVE and `deletedAt IS NULL`). `stock` used only when the product has no variants. `variantOptions` Json = `VariantOptionDefinition[]` from `src/types`. `ratingAvg` Decimal(3,2), `reviewsCount`, `soldCount` are denormalised. |
| `ProductVariant` | `options` Json `{key: value}`, own `price`/`stock`, `sku` unique, `label` (display string). |
| `ProductAttribute` | `value` is text + `valueType` STRING/NUMBER/BOOLEAN; unique (productId, key). |
| `InventoryMovement` | `delta` != 0, `resultingStock` >= 0, `referenceType`/`referenceId` (e.g. "order", order number). Product FK is RESTRICT: archive products instead of deleting once they have movements. |
| Stock decrement | Conditional update inside the order transaction: `UPDATE ... SET stock = stock - $q WHERE id = $id AND stock >= $q` (Prisma: `updateMany({ where: { id, stock: { gte: q } }, data: { stock: { decrement: q } } })`, check `count === 1`). CHECK `stock >= 0` is the backstop. |
| `Cart` | `userId` or `guestTokenHash` (CHECK one of them). Partial unique: one `ACTIVE` cart per user. `couponId` FK. |
| `CartItem` | `quantity` 1..1000 (CHECK). One line per (cart, product, variant): two partial unique indexes (variant NULL / not NULL) so NULL variants are deduplicated too. |
| `WishlistItem` | unique (userId, productId). |
| `Order` | `orderNumber` unique; `status` OrderStatus; `paymentStatus`; `paymentProvider`; customer/shipping/totals are snapshots (`customerName/Email/Phone`, `shippingMethodCode/Name`, `subtotal`, `discountTotal`, `shippingTotal`, `taxTotal`, `grandTotal`, `couponCode`). CHECK `discount_total <= subtotal`, all money >= 0. Orders are never deleted (FKs from items/addresses/history/payments are RESTRICT). `userId` SET NULL if a user is hard-deleted. |
| `OrderItem` | snapshot: `productName`, `productSlug`, `sku`, `variantLabel`, `options`, `imageUrl`, `unitPrice`, `quantity`, `discountTotal`, `lineTotal`; `productId`/`variantId` nullable (SET NULL). |
| `OrderAddress` | unique (orderId, type) with type SHIPPING/BILLING. |
| `OrderStatusHistory` | `fromStatus?`, `toStatus`, `note`, `actorId?`. |
| `Payment` | `attempt`, `providerReference` (unique per provider), `refundedAmount <= amount` (CHECK), `providerData` Json (sanitised). |
| `PaymentEvent` | unique (provider, providerEventId): insert first, catch P2002 = duplicate webhook. |
| `Refund` | `amount > 0`, `status` PENDING/SUCCEEDED/FAILED. |
| `ShippingMethod` + `ShippingRateRule` | `code` unique (standard/express/pickup), `baseRate`, `freeShippingThreshold`, `requiresAddress`; rules override by division/district/subtotal range, highest `priority` wins. Seeded values are UNCONFIRMED (`notes`). |
| `TaxRate` | `ratePercent` 0..100, `inclusive`, `isActive` (seeded inactive, 0 %, UNCONFIRMED). |
| `Coupon` | `type` PERCENT (value 0<v<=100) / FIXED (v>0) / FREE_SHIPPING (v=0) by CHECK; `startsAt`/`expiresAt`, `usageLimit`, `perUserLimit`, `usedCount`. `CouponRedemption` unique (couponId, orderId). |
| `Campaign` / `CampaignProduct` | `type` FLASH_SALE/BANNER, CHECK `endsAt > startsAt`; `salePrice`, optional `stockLimit`/`soldCount`; unique per (campaign, product, variant) incl. NULL variant. |
| `Review` | `rating` 1..5 (CHECK), `status` PENDING/APPROVED/REJECTED, unique (productId, userId) (imported demo reviews have `userId` NULL), `orderId` = proving order. |
| `ContactSubmission`, `NewsletterSubscriber`, `EmailOutbox`, `Notification` | outbox `status` CAPTURED for the dev/test transport. |
| `BusinessSetting` | `key` unique + `value` Json + `isPublic`. Seeded keys have EMPTY values. |
| `ContentBlock`, `Page`, `MediaAsset` | CMS; `Page.status` DRAFT/PUBLISHED; `MediaAsset.storageKey` and `url` unique. |
| `AuditLog` | append-only; indexes (actorId, createdAt), (entityType, entityId), (action, createdAt). |
| `IdempotencyKey` | unique (scope, key); `requestHash`, `status`, `responseStatus`, `responseBody`, `lockedUntil`, `expiresAt`. |

## Seeded reference data (`prisma/seed.ts`)

- Permissions: the 23 keys from API_CONTRACTS.md plus `*`.
- Roles (isSystem): `customer` (none), `support`, `catalog_manager`, `order_manager`, `admin` (`*` + every key).
- Shipping methods `standard` (60, free >= 1500), `express` (150), `pickup` (0, requiresAddress=false) - all UNCONFIRMED.
- Tax rate `VAT` 0 %, inactive, UNCONFIRMED.
- Business settings keys with empty values.

## Dev seed (`prisma/seed-dev.ts`, refuses NODE_ENV=production)

Demo catalogue from `src/data/**` (slugs preserved), demo coupons, and one synthetic account per role: `admin@example.test`, `catalog-manager@example.test`, `order-manager@example.test`, `support@example.test` (password = env `SEED_STAFF_PASSWORD`) and `customer@example.test` (password = env `SEED_DEV_PASSWORD`). Both env vars are required. Suggested dev-only local values: `Dev-Only-Staff-2026` / `Dev-Only-Pass-2026`.

## Error codes from constraints

- `P2002` unique violation (`meta.target` / constraint name), `P2003` FK violation, `P2025` record not found. CHECK violations surface as a driver error with Postgres code `23514` (constraint name in the message).
