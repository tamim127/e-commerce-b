# Schema ready (A02)

**Version: v3 (2026-12-23) - latest migration: `20261223033515_order_item_campaign` (adds OrderItem.campaignId; TL)** (run `npx prisma migrate deploy` again if you applied an earlier version)

## IMPORTANT: your database must be UTF8 (do this first)

The embedded Postgres cluster was initialised as **WIN1252**; every database created before
2026-12-23 ~03:10 UTC (`kb_a01` ... `kb_a10`, `kb_smoke`, `kb_integration`) is WIN1252 and
**cannot store Bengali text**. The init migration refuses to run on a non-UTF8 database
(clear error message). `backend/scripts/db-create.mjs` now always creates UTF8 databases
(`TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'`).

Recreate YOUR OWN database once (drops its data):

```bash
cd backend
node scripts/db-create.mjs kb_aNN --drop
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN npx prisma migrate deploy
```

Test DBs (`kb_test_*`) must also be created with `node scripts/db-create.mjs <name>`; a plain
`CREATE DATABASE` gives WIN1252.

## Apply

```bash
cd backend
npx prisma generate                       # client -> backend/src/generated/prisma (already generated)
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN npx prisma migrate deploy
```

Import: `import { PrismaClient, Prisma, OrderStatus, ... } from "../generated/prisma/client"` (use the shared `PrismaService`).
Decimal: `Prisma.Decimal`. Generator has `previewFeatures = ["partialIndexes", "postgresqlExtensions"]`; datasource enables `pg_trgm`.

## Models (v1)

Identity: `User`, `Role`, `Permission`, `RolePermission`, `UserRole`, `Session`, `EmailVerificationToken`, `PasswordResetToken`, `Address`
Catalogue: `Category` (tree via parentId), `Brand`, `Product`, `ProductVariant`, `ProductImage`, `ProductAttribute`, `InventoryMovement`
Cart: `Cart` (userId or guestTokenHash), `CartItem`, `WishlistItem`
Orders: `Order`, `OrderItem` (snapshots), `OrderAddress` (SHIPPING/BILLING snapshot), `OrderStatusHistory`
Payments: `Payment`, `PaymentEvent` (unique provider+providerEventId), `Refund`
Shipping/tax: `ShippingMethod`, `ShippingRateRule`, `TaxRate`
Promotions: `Coupon`, `CouponRedemption`, `Campaign` (FLASH_SALE/BANNER), `CampaignProduct`
Reviews: `Review`
Communication: `ContactSubmission`, `NewsletterSubscriber`, `EmailOutbox`, `Notification`
Content/settings: `BusinessSetting` (key + Json), `ContentBlock`, `Page`, `MediaAsset`
Operations: `AuditLog`, `IdempotencyKey` (unique scope+key)

Enums: `UserStatus`, `ProductStatus`, `AttributeValueType`, `InventoryReason`, `CartStatus`, `OrderStatus`, `PaymentStatus`, `PaymentProvider` (COD, SANDBOX, STRIPE, SSLCOMMERZ, BKASH, NAGAD), `RefundStatus`, `OrderAddressType`, `CouponType` (PERCENT, FIXED, FREE_SHIPPING), `CampaignType`, `ReviewStatus`, `ContactStatus`, `NewsletterStatus`, `EmailStatus`, `PageStatus`, `IdempotencyStatus`.

Quick reference for field names, constraints and gotchas: `engineering/contracts/database.md`.
Full documentation: `engineering/DATABASE_DOCUMENTATION.md`.
Schema change requests: append to `engineering/SCHEMA_REQUESTS.md`.

## Changelog

- v1 2026-12-23 `20261223030923_init`: all models above, CHECK constraints, partial unique indexes, UTF8 guard.
- v2 2026-12-23 `20261223032332_product_name_trgm_search`: `pg_trgm` extension + GIN trigram indexes on `products.name` and `products.name_en` (A04 optional request; speeds up ILIKE "%q%" search). Additive, no model changes.
