# Agent 02 (Database) status

Schema version: **v2** (`20261223030923_init`, `20261223032332_product_name_trgm_search`). See `engineering/SCHEMA_READY.md`.

## Done (with evidence)
- Schema v1: 44 models covering identity/RBAC, catalogue, inventory ledger, cart/wishlist, orders (snapshots), payments/events/refunds, shipping/tax, coupons/campaigns, reviews, communication, CMS/settings/media, audit, idempotency. Hand-written CHECK constraints + partial unique indexes (default address, active cart, cart/campaign lines incl. NULL variant). Applied to kb_dev and kb_a02; `prisma generate` OK; drift check (`migrate dev --create-only`) produced an empty migration (deleted). Backend `npx tsc --noEmit -p tsconfig.json`: no errors in my files.
- v2: pg_trgm + GIN trigram indexes on products.name / name_en (A04 optional request). Drift check empty.
- **Team-wide defect found and mitigated:** embedded cluster and all pre-existing DBs were WIN1252 (Bengali cannot be stored). `scripts/db-create.mjs` now creates UTF8 DBs and flags non-UTF8 ones; `scripts/dev-db.mjs` initialises new clusters as UTF8; `prisma.config.ts` uses UTF8 shadow DB `kb_dev_shadow`; init migration aborts on non-UTF8 DBs. Each agent must run `node scripts/db-create.mjs kb_aNN --drop` once (A03 already did).
- `prisma/seed.ts` + `prisma/seed-client.ts`: permissions (23 + `*`), 5 system roles, shipping standard/express/pickup (UNCONFIRMED), inactive 0 % VAT (UNCONFIRMED), 17 empty settings keys (A06 whitelist). Ran twice on kb_dev: identical counts.
- `prisma/seed-dev.ts`: refuses NODE_ENV=production (verified exit 1) and missing/weak passwords (verified). Imports 16 categories, 8 brands, 24 products, 56 variants, 72 reviews, 3 demo coupons, INITIAL inventory movements; accounts admin@, catalog-manager@, order-manager@, support@ (SEED_STAFF_PASSWORD), customer@example.test (SEED_DEV_PASSWORD) - A09 request DONE (marked in DECISION_LOG). Second run idempotent (0 new reviews). Bengali round-trip verified.
- `backend/test/db/integrity.e2e-spec.ts`: `DB_TEST_URL=postgresql://postgres:postgres@localhost:54329/kb_a02 npx jest --config test/jest-e2e.config.cjs --runInBand test/db` -> 25/25 pass (twice); leaves no rows behind.
- Docs: `engineering/DATABASE_DOCUMENTATION.md`, `engineering/contracts/database.md`, `engineering/SCHEMA_READY.md`.
- SCHEMA_REQUESTS processed up to 2026-12-23 (A03 done with name notes; A04/A06 superseded/withdrawn; pg_trgm done).

## Requests to others
- TL: add npm scripts `db:seed:dev` (`tsx prisma/seed-dev.ts`); `db:seed` already exists. Add `SEED_STAFF_PASSWORD`, `SEED_DEV_PASSWORD`, `SHADOW_DATABASE_URL`, `DB_TEST_URL` to env docs (A01 `backend/.env.example`, A10 ENVIRONMENT_VARIABLES.md).
- A10: CI must create the test DB as UTF8 (Postgres Docker image default is fine) and run `prisma migrate deploy` + `test/db`.

## Next (Priority 3 loop)
1. Every ~20 min: read `engineering/SCHEMA_REQUESTS.md` (and DECISION_LOG "Requests") for new rows addressed to A02.
2. For each: edit `backend/prisma/schema.prisma`, `DATABASE_URL=.../kb_dev npx prisma migrate dev --name <change>`, hand-add any CHECKs, `npx prisma generate`, `migrate deploy` on kb_a02, rerun `test/db`, append "done" row, bump SCHEMA_READY.md version + changelog.
3. Optional: retention purge job design (documented in DATABASE_DOCUMENTATION.md section 5, not implemented).

## Blockers
- None.
