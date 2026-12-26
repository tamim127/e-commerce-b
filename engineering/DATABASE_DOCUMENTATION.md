# Database documentation

Owner: Agent 02 (Database). Engine: PostgreSQL 17 (UTF8). ORM: Prisma 7.10 (`prisma-client` generator, CJS, driver adapter `@prisma/adapter-pg`).
Schema: `backend/prisma/schema.prisma`. Migrations: `backend/prisma/migrations/`. Current version: see `engineering/SCHEMA_READY.md`.
Quick reference for developers: `engineering/contracts/database.md`.

## 1. Conventions

| Topic | Rule |
|---|---|
| Naming | Models PascalCase singular -> tables snake_case plural (`@@map`); fields camelCase -> columns snake_case (`@map`). |
| Keys | `uuid` primary keys (`@default(uuid()) @db.Uuid`); join tables use composite PKs (`role_permissions`, `user_roles`). |
| Time | `timestamptz(3)`; `created_at` on every table, `updated_at` on mutable tables. UI renders Asia/Dhaka. |
| Money | `numeric(12,2)` Taka (max 9,999,999,999.99), `Prisma.Decimal` in code; never float. Rates: `numeric(7,4)` percent; ratings `numeric(3,2)`. |
| Enums | Postgres enums, UPPER_SNAKE values. |
| Secrets | Passwords: argon2id hash only (m=19 MiB, t=2, p=1). All tokens (session, email verification, password reset, guest cart, guest order access, newsletter confirm/unsubscribe) stored as SHA-256 hex, never raw. |
| Soft delete | `users.deleted_at`, `products.deleted_at` (+ `products.status = ARCHIVED`). Orders are never deleted. |
| Text | Bengali-first. Databases MUST be UTF8 (see section 7). |

## 2. Entity-relationship diagram

```mermaid
erDiagram
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  roles ||--o{ role_permissions : has
  permissions ||--o{ role_permissions : in
  users ||--o{ sessions : has
  users ||--o{ email_verification_tokens : has
  users ||--o{ password_reset_tokens : has
  users ||--o{ addresses : has
  users ||--o{ carts : owns
  users ||--o{ wishlist_items : saves
  users ||--o{ orders : places
  users ||--o{ reviews : writes
  users ||--o{ notifications : receives
  users ||--o{ audit_logs : acts

  categories ||--o{ categories : parent_of
  categories ||--o{ products : contains
  brands ||--o{ products : makes
  products ||--o{ product_variants : has
  products ||--o{ product_images : has
  products ||--o{ product_attributes : has
  media_assets ||--o{ product_images : used_by
  products ||--o{ inventory_movements : ledger
  product_variants ||--o{ inventory_movements : ledger
  products ||--o{ reviews : receives

  carts ||--o{ cart_items : contains
  products ||--o{ cart_items : in
  product_variants ||--o{ cart_items : in
  coupons ||--o{ carts : applied_to
  products ||--o{ wishlist_items : in

  orders ||--|{ order_items : contains
  orders ||--|{ order_addresses : ships_to
  orders ||--o{ order_status_history : history
  orders ||--o{ payments : paid_by
  payments ||--o{ payment_events : webhooks
  payments ||--o{ refunds : refunded_by
  orders ||--o{ refunds : has
  shipping_methods ||--o{ orders : ships
  shipping_methods ||--o{ shipping_rate_rules : priced_by
  coupons ||--o{ coupon_redemptions : redeemed
  orders ||--o{ coupon_redemptions : uses
  orders ||--o{ reviews : proves
  products ||--o{ order_items : snapshot_of

  campaigns ||--o{ campaign_products : includes
  products ||--o{ campaign_products : on_sale
  product_variants ||--o{ campaign_products : on_sale

  users ||--o{ business_settings : updated
  users ||--o{ pages : updated
  users ||--o{ contact_submissions : handles
  users ||--o{ idempotency_keys : sends
```

Standalone tables (no FKs): `tax_rates`, `content_blocks`, `newsletter_subscribers`, `email_outbox`.

## 3. Tables

### Identity and access
| Table | Purpose | Key constraints |
|---|---|---|
| `users` | Customers and staff. `status` ACTIVE/SUSPENDED/DISABLED, `email_verified_at`, `marketing_opt_in`, soft delete. | `email` unique + CHECK lower-cased/trimmed; `phone` CHECK `^01[3-9]\d{8}$` (nullable, indexed, not unique). |
| `roles`, `permissions`, `role_permissions`, `user_roles` | RBAC. Permission keys from API_CONTRACTS.md plus `*` (admin). `roles.is_system` = seeded. | Unique `roles.name`, `permissions.key`; role delete is RESTRICTED while users hold it; user delete cascades `user_roles`. |
| `sessions` | Opaque DB sessions: `token_hash`, sliding `expires_at`, `absolute_expires_at`, `revoked_at`, ip/UA. | `token_hash` unique; CHECK `expires_at <= absolute_expires_at`; cascade on user delete. |
| `email_verification_tokens`, `password_reset_tokens` | Single-use hashed tokens with `expires_at`, `used_at`. | `token_hash` unique; cascade on user delete. |
| `addresses` | Saved customer addresses (division/district/upazila/address line). | Partial unique `addresses_one_default_per_user` (one `is_default` per user); phone CHECK. |

### Catalogue
| Table | Purpose | Key constraints |
|---|---|---|
| `categories` | Tree (`parent_id`), Bengali `name`, `name_en`, `filterable_attributes text[]`, SEO fields. | `slug` unique; parent delete RESTRICT; CHECK not own parent. Cycles deeper than 1 level are prevented in application code (A04). |
| `brands` | Brands with logo and featured flag. | `slug` unique; product `brand_id` SET NULL on delete. |
| `products` | Product master: `status` DRAFT/ACTIVE/ARCHIVED, price/compare-at, `stock` (only for products without variants), `variant_options` json, denormalised `rating_avg`, `reviews_count`, `sold_count`, `delivery_days`, tags, SEO, `published_at`, `deleted_at`. | `slug` unique, `sku` unique (nullable); CHECKs: price/compare >= 0, stock >= 0, rating 0..5, counts >= 0; category RESTRICT; GIN trigram indexes on `name`, `name_en` (v2). |
| `product_variants` | Purchasable variants: `options` json, `label`, own price/stock, image. | `sku` unique; CHECK stock >= 0, money >= 0; cascade on product delete. |
| `product_images` | Ordered gallery; optional `media_asset_id`. | cascade on product delete; media SET NULL. |
| `product_attributes` | Spec name/value pairs with `value_type` and `unit`. | unique (product_id, key); index (key, value) for facets. |
| `inventory_movements` | Stock ledger: `reason` (INITIAL, ORDER, ORDER_CANCELLED, RESTOCK, ADJUSTMENT, RETURN, DAMAGE), signed `delta`, `resulting_stock`, reference, actor. | CHECK delta <> 0, resulting_stock >= 0; product RESTRICT (history keeps products: archive instead of deleting). |

### Cart and wishlist
| Table | Purpose | Key constraints |
|---|---|---|
| `carts` | Guest (`guest_token_hash`) or user cart; `status` ACTIVE/MERGED/CONVERTED/ABANDONED; `coupon_id`; `expires_at`. | CHECK owner present; partial unique `carts_one_active_per_user`; `guest_token_hash` unique. |
| `cart_items` | Lines with quantity. | CHECK quantity 1..1000; partial unique indexes for (cart, product, variant) and (cart, product) when variant is NULL. |
| `wishlist_items` | User wishlist. | unique (user_id, product_id). |

### Orders and payments
| Table | Purpose | Key constraints |
|---|---|---|
| `orders` | Order header with snapshots of customer, shipping method and totals; `status`, `payment_status`, `payment_provider`, `guest_access_token_hash`, lifecycle timestamps. | `order_number` unique; CHECK money >= 0, discount <= subtotal, currency BDT; user SET NULL; indexes (status, created_at), (payment_status, created_at), (user_id, created_at), customer_phone. |
| `order_items` | Line snapshots (name, slug, SKU, variant label/options, image, unit price, quantity, discount, line total). | CHECK quantity > 0, money >= 0; order RESTRICT; product/variant SET NULL. |
| `order_addresses` | Shipping / billing address snapshot. | unique (order_id, type). |
| `order_status_history` | Status transitions with note and actor. | order RESTRICT. |
| `payments` | One row per payment attempt: provider, status, amount, `refunded_amount`, `provider_reference`, sanitised `provider_data`. | unique (provider, provider_reference); CHECK refunded <= amount, attempt >= 1. |
| `payment_events` | Webhook/event log. | unique (provider, provider_event_id) = replay protection. |
| `refunds` | Refund requests and results. | CHECK amount > 0. |

### Shipping, tax, promotions
| Table | Purpose | Key constraints |
|---|---|---|
| `shipping_methods` | `code`, names, `base_rate`, `free_shipping_threshold`, delivery days, `requires_address`, `notes` (UNCONFIRMED provenance). | `code` unique; CHECK money >= 0, max days >= min days. |
| `shipping_rate_rules` | Optional overrides by division/district/subtotal range with priority. | CHECK rate >= 0, max >= min. |
| `tax_rates` | Configurable tax (seeded inactive 0 % VAT, UNCONFIRMED). | `code` unique; CHECK 0..100. |
| `coupons` | PERCENT / FIXED / FREE_SHIPPING, min subtotal, max discount, window, usage limits. | `code` unique + CHECK upper-case; CHECK value by type (PERCENT 0<v<=100, FIXED v>0, FREE_SHIPPING v=0), limits > 0, window valid. |
| `coupon_redemptions` | Coupon use per order (per-user limit evidence). | unique (coupon_id, order_id). |
| `campaigns`, `campaign_products` | Flash sales and banners; per-product/variant sale price, optional stock cap. | CHECK ends_at > starts_at; sale price >= 0; partial unique per (campaign, product, variant). |

### Reviews, communication, content, operations
| Table | Purpose | Key constraints |
|---|---|---|
| `reviews` | Ratings with moderation (`status` PENDING/APPROVED/REJECTED), `verified_purchase`, proving `order_id`. | CHECK rating 1..5; unique (product_id, user_id). |
| `contact_submissions` | Contact form inbox with workflow status. | index (status, created_at). |
| `newsletter_subscribers` | Double opt-in: hashed confirm/unsubscribe tokens, `consent_at`, `consent_ip`, `consent_source`, `confirmed_at`, `unsubscribed_at`. | `email` unique + CHECK lower-case. |
| `email_outbox` | Every outgoing email; dev/test transport stores rows as CAPTURED and never sends. | index (status, created_at), (to, created_at). |
| `notifications` | In-app notifications (customer or staff audience). | cascade on user delete. |
| `business_settings` | Key/value (json) settings, `is_public` for `GET /content/site`. | `key` unique. |
| `content_blocks`, `pages` | Home sections/hero banners; CMS pages (policies) with SEO and DRAFT/PUBLISHED. | `key`/`slug` unique. |
| `media_assets` | Uploaded files (storage key, URL, mime, size, dimensions, sha256). | `storage_key`, `url` unique. |
| `audit_logs` | Append-only admin/security audit trail. | indexes (actor_id, created_at), (entity_type, entity_id), (action, created_at), (created_at). |
| `idempotency_keys` | Stored responses for `Idempotency-Key` requests. | unique (scope, key); index expires_at. |

## 4. Integrity rules not expressible in Prisma

Hand-written in `migrations/20261223030923_init/migration.sql` (end of file): all CHECK constraints listed above (`*_chk`), and a guard at the top that aborts on non-UTF8 databases. Partial unique indexes are declared in the schema (`partialIndexes` preview feature), so Prisma keeps them in sync. Prisma does not diff CHECK constraints, so later `migrate dev` runs neither recreate nor drop them; **any change to a CHECK must be written by hand in a new migration**.

Concurrency rule for stock (A04 `InventoryService`): decrement with a conditional update inside the order transaction (`updateMany({ where: { id, stock: { gte: qty } }, data: { stock: { decrement: qty } } })` and require `count === 1`), then write an `inventory_movements` row with `resulting_stock`. Under READ COMMITTED the second concurrent transaction waits for the row lock and re-evaluates the WHERE clause, so the last unit is sold once (proven by `test/db/integrity.e2e-spec.ts`). The CHECK `stock >= 0` is the backstop.

## 5. Retention notes (proposals; durations need owner/legal confirmation)

| Data | Proposal |
|---|---|
| Orders, order items/addresses/history, payments, refunds, payment events | Keep (accounting/tax records; Bangladesh retention period UNCONFIRMED). Never hard-delete; FKs are RESTRICT. |
| Sessions | Delete rows 30 days after `expires_at`/`revoked_at`. |
| Verification / reset tokens | Delete 7 days after `expires_at` or `used_at`. |
| Idempotency keys | Delete after `expires_at` (24 h suggested). |
| Email outbox | Purge `data`/bodies after 30 days (contain one-time links); keep metadata 90 days. |
| Carts | Delete guest carts 30 days after `updated_at`; ABANDONED/MERGED after 90 days. |
| Contact submissions | 1 year after RESOLVED/SPAM. |
| Newsletter | Unsubscribed: keep email + `unsubscribed_at` as suppression evidence; drop IP after 1 year. |
| Audit logs | 1 year minimum. |
| Users | Account deletion = anonymise PII (`email` -> `deleted+<id>@invalid.example`, name/phone cleared, `deleted_at` set); orders keep their own snapshots. |

No purge job exists yet (candidate for a scheduled task in the backend; not implemented).

## 6. Migrations

- Only A02 creates migrations: `cd backend && DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_dev npx prisma migrate dev --name <change>` (uses the UTF8 shadow DB `kb_dev_shadow`, configured in `prisma.config.ts`, override with `SHADOW_DATABASE_URL`). Then `npx prisma generate`, bump `SCHEMA_READY.md`.
- Everyone else and every environment: `npx prisma migrate deploy` (never `migrate dev` / `db push` / `migrate reset` outside your own DB).
- Migrations are additive and forward-only. Destructive changes use expand/contract: add new column -> backfill -> switch code -> drop in a later release.
- Production: run `prisma migrate deploy` as a release step before the new API version starts; take a backup first (see BACKUP_AND_RECOVERY.md). `CREATE EXTENSION pg_trgm` needs a role allowed to create trusted extensions (database owner on PG 13+).
- History: `20261223030923_init` (v1), `20261223032332_product_name_trgm_search` (v2).

## 7. UTF8 requirement (local embedded server)

The embedded Windows Postgres cluster was initialised with WIN1252 (`template1` too), so a plain `CREATE DATABASE` cannot store Bengali. Fixes:
- `backend/scripts/db-create.mjs <db> [--drop]` always creates `ENCODING 'UTF8' TEMPLATE template0 LC_COLLATE 'C' LC_CTYPE 'C'` and refuses to report an existing non-UTF8 DB as ready.
- `backend/scripts/dev-db.mjs` initialises NEW clusters with `--encoding=UTF8 --locale=C`.
- The init migration raises an error on non-UTF8 databases.
- Docker/production Postgres images default to UTF8 (`en_US.utf8`); the guard still protects against misconfiguration. Note: local `C` collation sorts by code point; production collation may order text slightly differently.

## 8. Seeding

| Script | Environments | Content | Idempotency |
|---|---|---|---|
| `prisma/seed.ts` | all (incl. production) | 24 permissions (23 catalogue keys + `*`), 5 system roles (`customer`, `support`, `catalog_manager`, `order_manager`, `admin`), shipping methods `standard` (60 Tk, free from 1500 Tk, 2-5 days), `express` (150 Tk, 1-2 days), `pickup` (0 Tk, no address) all marked UNCONFIRMED in `notes`, `VAT` tax row 0 % inactive UNCONFIRMED, 17 business-setting keys (A06 whitelist) with EMPTY values (`lowStockThreshold` = 5). | upserts; config rows create-only (admin edits are never overwritten); role grants add-only. |
| `prisma/seed-dev.ts` | dev/test only (refuses `NODE_ENV=production`) | runs `seed.ts`, then imports the storefront demo data from `src/data/` (16 categories, 8 brands, 24 products, 56 variants, images, attributes, 72 approved anonymous reviews, 3 demo coupons `BAJAR10`/`GIFT200`/`FREESHIP`, INITIAL inventory movements) and synthetic accounts. Demo `rating_avg`/`reviews_count` are imported as-is so the demo storefront looks unchanged. | upserts by slug/SKU/code/email; reviews and initial movements only once. |

Synthetic accounts (all `@example.test`, reserved domain, email pre-verified):

| Email | Role | Password env |
|---|---|---|
| `admin@example.test` | admin | `SEED_STAFF_PASSWORD` |
| `catalog-manager@example.test` | catalog_manager | `SEED_STAFF_PASSWORD` |
| `order-manager@example.test` | order_manager | `SEED_STAFF_PASSWORD` |
| `support@example.test` | support | `SEED_STAFF_PASSWORD` |
| `customer@example.test` | customer | `SEED_DEV_PASSWORD` |

Both variables are required (8+ chars, at least one digit and one non-digit); nothing is hard-coded. Suggested **dev-only** local values: `SEED_STAFF_PASSWORD=Dev-Only-Staff-2026`, `SEED_DEV_PASSWORD=Dev-Only-Pass-2026` (never use them anywhere reachable from the internet).

Commands (TL to add npm scripts `db:seed` / `db:seed:dev`):

```bash
cd backend
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN npx tsx prisma/seed.ts
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN SEED_STAFF_PASSWORD=... SEED_DEV_PASSWORD=... npx tsx prisma/seed-dev.ts
```

The demo files are loaded through tsx's `require` hook; they only use type-only `@/types` imports (erased at runtime), so no path-alias mapping is needed. Local interfaces in `seed-dev.ts` mirror `src/types` so the backend type-check stays independent of the frontend.

## 9. Test database setup

```bash
cd backend
node scripts/db-create.mjs kb_a02                     # or kb_test_<name>; always via this script (UTF8)
DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a02 npx prisma migrate deploy
DB_TEST_URL=postgresql://postgres:postgres@localhost:54329/kb_a02 npx jest --config test/jest-e2e.config.cjs --runInBand test/db
```

`test/db/integrity.e2e-spec.ts` (25 tests) covers: UTF8 + Bengali round-trip; unique constraints (email, slug, SKU, one default address, one active cart, cart line dedupe incl. NULL variants, webhook replay, idempotency key); CHECK constraints (stock, money, discount <= subtotal, quantities, rating, coupon sanity, email case, phone format, cart owner, campaign window, refunded <= amount); FK, cascade and restrict rules (product cascade, inventory/category restrict, user delete keeps orders, orders undeletable, order item snapshots survive product deletion); concurrent last-unit decrement; Decimal round-trip, rounding and overflow. The suite refuses to run against `kb_dev` and removes its own rows.
