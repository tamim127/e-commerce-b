# Database contracts (TL conventions; A02 owns the schema)

- PostgreSQL 17, Prisma 7.10 (`prisma-client` generator, `moduleFormat = "cjs"`, output `../src/generated/prisma`), `prisma.config.ts` reads `DATABASE_URL`.
- Models PascalCase singular, mapped to snake_case plural tables (`@@map("order_items")`), columns snake_case via `@map`. Fields camelCase in TS.
- Primary keys `String @id @default(uuid()) @db.Uuid`. Every table has `createdAt @default(now())`, mutable tables `updatedAt @updatedAt`. Soft-delete only where retention needs it (`deletedAt` on products, users); orders are never deleted.
- Money: `Decimal @db.Decimal(12, 2)`, never Float. Order and order-item rows snapshot names, SKU, unit price, discounts, shipping and totals at purchase time.
- Inventory: `stock` on the variant (or product without variants) + `InventoryMovement` ledger (reason enum, delta, resultingStock, reference). Decrements use a conditional update (`stock >= qty`) inside a transaction; CHECK constraint `stock >= 0` via SQL in the migration.
- Enums as Prisma enums (UPPER_SNAKE): OrderStatus, PaymentStatus, PaymentProvider, UserStatus, ReviewStatus, CouponType, InventoryReason, etc.
- Secrets: password as argon2id hash only; session, verification and reset tokens stored as SHA-256 hashes with `expiresAt` and `usedAt`.
- Indices on every FK, slugs unique, `(status, createdAt)` on orders, trigram/GIN for product search only if a migration adds `pg_trgm` (document it).
- Seeds: `prisma/seed.ts` = reference data needed in every environment (roles, permissions, shipping methods, business settings skeleton with EMPTY business facts). `prisma/seed-dev.ts` = development/demo catalogue imported from the existing demo data (`src/data/**`), synthetic users `*@example.test`; refuses to run when `NODE_ENV=production`.
- Migrations: only A02 creates them (`prisma migrate dev` on `kb_dev`). Everyone else applies with `prisma migrate deploy` on their own DB. Never `migrate reset` on any DB other than your own `kb_aNN`/`kb_test_*`.
