-- Hardening round (backend engineer, 2026-12-24): additive, index-only migration. No table is rewritten and nothing is dropped.
--
-- Plain CREATE INDEX takes a SHARE lock (reads continue, writes wait) for the build time. These tables are small for a single
-- shop (thousands of rows: a build takes milliseconds to a few seconds). Prisma Migrate runs a migration file as one multi-statement
-- batch, where CREATE INDEX CONCURRENTLY is not allowed, so CONCURRENTLY is NOT used here. For a very large table build the
-- same statements by hand with CONCURRENTLY first (outside a transaction) and let this migration skip them via IF NOT EXISTS.

-- Case-insensitive / equality email lookups (guest-order claiming, first-order coupon check, admin search).
CREATE INDEX IF NOT EXISTS "orders_customer_email_idx" ON "orders"("customer_email");
CREATE INDEX IF NOT EXISTS "orders_customer_email_lower_idx" ON "orders"(lower("customer_email"));
CREATE INDEX IF NOT EXISTS "users_email_lower_idx" ON "users"(lower("email"));

-- Trigram (pg_trgm, already installed by 20261223032332) for the ILIKE '%q%' columns that had no index.
CREATE INDEX IF NOT EXISTS "products_sku_trgm_idx" ON "products" USING GIN ("sku" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "products_slug_trgm_idx" ON "products" USING GIN ("slug" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "product_variants_sku_trgm_idx" ON "product_variants" USING GIN ("sku" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "brands_name_trgm_idx" ON "brands" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "users_email_trgm_idx" ON "users" USING GIN ("email" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "users_full_name_trgm_idx" ON "users" USING GIN ("full_name" gin_trgm_ops);
