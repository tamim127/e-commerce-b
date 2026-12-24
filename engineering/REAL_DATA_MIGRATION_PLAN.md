# Real data migration plan (demo to own catalogue, optional external product feed)

Design only. Prerequisite: the P0 guards in `ARCHITECTURE_REVIEW_V2.md` section 3.

## 1. Data model additions (expand phase, all additive and nullable)

- `products.source` enum (`MANUAL | IMPORT | FEED | DEMO`), `external_ref`, `feed_id`, `price_locked`, `stock_locked`, `last_synced_at`.
- `import_jobs` (id, kind CSV|FEED, status, dry_run, file_sha256, idempotency_key unique, created_by, counts jsonb, error_report key, started_at, finished_at).
- `import_job_rows` (job_id, row_no, sku, action CREATE|UPDATE|SKIP|ERROR, errors jsonb, before jsonb), kept 30 days.
- `product_feeds` (id, name, kind, base_url, enabled, kill_switch, schedule, mapping jsonb, price_rule jsonb, stock_rule jsonb, secret_ref), `feed_runs`, `feed_item_state` (feed_id, external_id, content_hash, last_seen_at, missing_runs).
- `system_flags(key, value)` holding `data_profile`.

## 2. Admin product CRUD with images

Endpoints exist in `modules/catalog/admin-catalog.controller.ts`; harden them.
- Permission `catalog.write` on every route; audit every change with a before/after diff in `audit_logs.metadata`.
- Images go through `media` (sniffed type, size cap, random flat key); max 8 per product, first is primary, Bengali alt text required. Reject external URLs by changing `backend/src/modules/catalog/dto/admin-catalog.dto.ts:27` to `/media/...` only; the feed mirror job is the only way remote images enter.
- Validation: SKU `^[A-Z0-9][A-Z0-9._-]{1,63}$` upper-cased on write and unique; price a decimal string with at most 2 places; `compareAtPrice > price`; stock integer 0..1,000,000; slug generated from the name and immutable once published (redirect table on change).
- Publishing `DRAFT -> ACTIVE` requires name, price, one image, category and stock.

## 3. CSV import and export

Format: UTF-8 (BOM tolerated), comma separated, RFC 4180 quoting, header row required, max 5 MB and 5,000 rows per file.

```
sku,name_bn,name_en,slug,category_slug,brand_slug,price,compare_at_price,stock,low_stock_threshold,status,description_bn,description_en,image_urls,weight_grams,variant_of,variant_label,attributes
KB-RICE-5KG,মিনিকেট চাল ৫ কেজি,Miniket rice 5 kg,miniket-rice-5kg,grocery,,520.00,560.00,120,10,ACTIVE,...,/media/a1.jpg|/media/a2.jpg,5000,,,origin=Dinajpur;grade=A
```

Rules: `sku` required and unique in the file; `price` a decimal string with a dot and at most 2 places (no separators or currency symbol); `status` in DRAFT, ACTIVE, ARCHIVED; `image_urls` pipe separated, only `/media/` keys already uploaded or https URLs on `IMAGE_MIRROR_ALLOWLIST` (queued for mirroring, product stays DRAFT until mirrored); `variant_of` names the parent SKU; `attributes` is `key=value;key=value`; unknown columns are an error. Formula injection: on export, prefix cells starting with `= + - @` with `'`; on import reject such cells outside numeric columns.

Pipeline
1. `POST /admin/imports` (multipart, `Idempotency-Key` required, permission `catalog.import`, throttle 5 per minute per user). Stores the file and its sha256; same sha256 and key returns the existing job.
2. Dry run is the default: parse, validate every row, resolve categories and brands, compute per-row action (CREATE, UPDATE with changed-field diff, SKIP when identical) with no writes. Output: counts, first 100 diffs, and a downloadable error report CSV (`row_no,sku,column,code,message_bn,message_en`).
3. `POST /admin/imports/:id/commit` only if the dry run had zero errors (or `allowPartial=true`, which skips error rows and reports it). Batches of 200 rows, one transaction per batch, upsert by SKU, idempotent through a per-row content hash (re-running the same file writes nothing). Stock changes go through `InventoryService` (movement row plus audit, reason `IMPORT`), not direct updates.
4. Over 500 rows the commit runs in the worker; `GET /admin/imports/:id` shows progress.
5. Revert: `POST /admin/imports/:id/revert` restores pre-images for 30 days, only for rows not changed since.
- Export: `GET /admin/products/export.csv` streams with keyset pagination using the same columns (export, edit, import round-trips); permission `catalog.export`, audit logged, rate limited.
- Bulk stock: a file of `sku,stock` (set) or `sku,delta`, same dry-run and commit flow, rows locked `FOR UPDATE` in SKU order, never negative.

## 4. Generic external product-feed adapter

```ts
interface ProductFeedSource {
  readonly kind: string;
  listChanges(cursor: string | null, signal: AbortSignal): Promise<{ items: RawFeedItem[]; nextCursor: string | null; done: boolean }>;
  getItem(externalId: string, signal: AbortSignal): Promise<RawFeedItem | null>;
  healthCheck(): Promise<void>;
}
interface FeedMapper { map(raw: RawFeedItem, cfg: FeedMapping): MappedProduct | MappingError }
```

- Mapping layer: declarative JSON per feed (`field -> jsonpath | constant | transform`), transforms from an allow-list (trim, lower, slugify, lookup table, divide by 100, stored-rate currency convert). No `eval`. Output is validated by the same rules as admin CRUD; an invalid item is recorded and never half written. Unmapped categories go to a review queue, not the storefront.
- HTTP client: https only, connect timeout 5 s, total 20 s, 10 MB response cap, host allow-list per feed, DNS resolved and private, loopback and link-local addresses rejected (SSRF), no redirects to other hosts, credentials only from the secret store via `secret_ref`.
- Rate limiting and retries: token bucket per feed (default 2 requests per second), honour `Retry-After` and 429; retry network errors, 5xx, 408, 429 with exponential backoff and full jitter (1 s doubling, cap 60 s, 5 attempts); circuit breaker opens after 5 consecutive failures for 15 minutes and alerts.
- Idempotent sync job: job key `feed:{id}:{window}`; single flight through `pg_try_advisory_lock(hash(feed_id))`; cursor saved after each committed page so a crash resumes; items compared by `content_hash` so unchanged items cost no writes; upsert by `(feed_id, external_id)` with SKU `<FEEDCODE>-<external_id>` (cannot collide with own SKUs).
- Price rules: `sell = round_half_up(cost * (1 + margin) + fixed_fee)` in integer paisa, optional price-ending rule, `min_margin` floor. A single update moving price more than 40 percent (configurable) is parked for admin approval. `price_locked` products are skipped.
- Stock rules: sellable stock is `max(0, feed_stock - safety_buffer)`; feed out of stock sets 0; items missing for 3 consecutive full runs become ARCHIVED (never hard deleted); if no successful run for 48 h the feed's products become not orderable rather than selling stale data; `stock_locked` is skipped.
- Image mirroring: download (https, allow-listed host, 8 MB cap), sniff jpeg/png/webp (reject SVG), strip EXIF, resize variants, store under random keys in object storage, record source URL and sha256 for dedupe. A product stays hidden until its primary image is mirrored. No hotlinking.
- Kill switch: `product_feeds.kill_switch` plus global `FEEDS_ENABLED=false`, checked at job start and between pages; "Pause sync" in admin leaves existing data untouched; an audited "emergency archive all FEED products" action exists.
- What to log (structured, no secrets, no raw payloads): `feed_id, run_id, page, items_seen, created, updated, skipped, parked, errors, duration_ms, http_status, retry_count`; per-item `{externalId, code}`. Metrics: run duration, items per run, error ratio, seconds since last success. Alerts: error ratio over 5 percent, failed run, stale feed, circuit open.
- Business gates before enabling a feed: written permission to use the supplier's data and images, tax and price display rules, fulfilment SLA (all UNCONFIRMED; the owner must confirm).

## 5. Demo to real, no downtime (five steps)

1. Expand: deploy the additive migration and the guarded seed and profile code; keep `DATA_PROFILE=demo` so the live demo continues; remove `SEED_DEMO_CATALOGUE` from `.env.live` so the demo seed cannot rerun; take a backup and run a restore drill first.
2. Stage invisibly: import the owner's CSV into the live DB as DRAFT with `source=IMPORT` (dry run, then commit), upload images, review every product in the admin preview and on a staging build against a DB copy.
3. Cutover in one audited transaction (admin action "Go live with real catalogue"): publish validated IMPORT products, archive all `source=DEMO` products (never delete; old orders reference them), deactivate `*@example.test` accounts, set `data_profile=real`, revalidate catalogue cache tags. Carts holding demo items get the normal "unavailable" handling.
4. Harden: readiness fails if an ACTIVE demo product or demo image host exists; remove `images.pexels.com` and `cdn.dummyjson.com` from `next.config.ts` and CSP in the next release; run the k6 smoke; enable alerts.
5. Optional feed: create it disabled, run dry-run for a week against the manual catalogue, enable with conservative bounds, wire the kill switch to an alert.

Rollback: snapshot the DB and note the timestamp before step 3. "Revert cutover" re-activates the archived demo set, archives the imported set and sets `data_profile=demo` (the production guard allows this only with `ALLOW_DEMO_IN_PRODUCTION=I_UNDERSTAND` during the rollback window). Orders placed meanwhile stay valid because products are archived, never deleted. For data corruption: restore the snapshot to a new database, switch `DATABASE_URL`, replay interim orders from audit logs. Frontend rollback is redeploying the previous image; the schema stays (additive).

## 6. Acceptance checks

Dry run of 5,000 rows under 30 s; re-importing the same file writes 0 rows; 20 parallel checkouts for 5 units sell exactly 5; production build and API refuse to start with demo flags; a feed sync killed with `kill -9` resumes without duplicates; the kill switch stops a running sync within one page.
