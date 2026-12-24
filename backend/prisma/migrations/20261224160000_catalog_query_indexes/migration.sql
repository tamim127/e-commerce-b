-- Capacity round (2026-12-24): additive, index/function-only migration. No table is rewritten, nothing is dropped.
-- (Plain CREATE INDEX, see 20261224090000_hardening_indexes for why CONCURRENTLY is not used.)

-- 1. Tag search. `array_to_string(tags, ' ') ILIKE '%q%'` could not use an index (array_to_string is STABLE, so it cannot be
--    indexed directly). An IMMUTABLE wrapper (a plain space join of a text[] is deterministic) makes a trigram index possible.
--    ProductsService.textMatch calls kb_tags_text(p.tags), the same expression, so the planner can use it.
CREATE OR REPLACE FUNCTION kb_tags_text(tags text[]) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  AS $$ SELECT array_to_string(tags, ' ') $$;
CREATE INDEX IF NOT EXISTS "products_tags_trgm_idx" ON "products" USING GIN (kb_tags_text("tags") gin_trgm_ops);

-- 2. Public listing: every storefront query filters status = ACTIVE and deleted_at IS NULL. Partial indexes cover only those rows,
--    so they stay small and serve (a) the per-category product counts (category list) and (b) the default sort (featured, popular, newest).
CREATE INDEX IF NOT EXISTS "products_public_category_idx" ON "products" ("category_id") WHERE "status" = 'ACTIVE' AND "deleted_at" IS NULL;
CREATE INDEX IF NOT EXISTS "products_public_default_sort_idx" ON "products" ("is_featured" DESC, "sold_count" DESC, "created_at" DESC, "id") WHERE "status" = 'ACTIVE' AND "deleted_at" IS NULL;
