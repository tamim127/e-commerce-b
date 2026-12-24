# Architecture review v2 (backend-weighted)

Scope: review and design only, no product code changed. Tree: wip/features-v2 worktree. Reviewed 2026-12-24 by static reading; no load test was run (the plan is in 1.12).

## 0. Verdict

The backend is a sound modular monolith: global validation pipe, one error envelope with request ids, helmet, CORS allow-list, Redis-backed throttling with a resilient fallback, idempotency keys, Argon2, `FOR UPDATE` and conditional decrements for stock, money converted to integer paisa before arithmetic, pino logs, Terminus health. The gaps are not in the core commerce path. They are: (a) demo data has a bypass into the live stack, (b) there is no job runner (mail is sent inline, no retry), (c) there is no import or feed pipeline for real data, (d) storage and secrets are single-PC, (e) CI has no SAST, secret or container scanning, (f) three copies of the money helpers.

## 1. Backend structure

1.1 Modules (23 under `backend/src/modules`): auth, users, roles, catalog, inventory, cart, checkout, orders, payments, promotions, shipping, tax, reviews, wishlist, stock-alerts, content, communication, settings, media, mail, audit, admin-dashboard, health. Boundaries are reasonable.
- `catalog` has two Nest modules (`catalog.module.ts`, `commerce.module.ts`); `stock-alerts` is called from `inventory`, which is called from `orders` and `checkout`. Add `eslint-plugin-import` `no-cycle` and `dependency-cruiser` to CI (rule: a module imports another only through its exported service, never its `domain/` or `dto/`).
- Layering is controller -> service -> Prisma. There is no repository layer; acceptable at this size. `Tx` passed between inventory, stock-alerts and orders is the only intended Prisma leak. Introduce a persistence port only for the new feed and import modules (swappable in tests).
- Shared code in `common/` is clean except money (finding A1).

1.2 Error model: `{ code, message, fieldErrors?, details?, requestId }` via `AllExceptionsFilter`, codes in `common/error-codes.ts`. Good. Messages are Bengali and part of the contract; document that clients switch on `code`, never on `message`.

1.3 Config validation: class-validator env classes (`config/validate-env.ts`) fail fast at boot. Good. Add a production profile check that refuses to boot in production with `SWAGGER_ENABLED=true`, `TRUST_PROXY=false`, sandbox payment provider, outbox mail transport, local-disk media, `THROTTLE_ENABLED=false`, unless an explicit `ALLOW_*` override is set. Today `TRUST_PROXY=false` only logs a warning (`backend/src/app.setup.ts:62-66`).

1.4 API versioning: prefix `api/v1` (`app.setup.ts:13`). Missing: a deprecation policy. Rule: additive changes are free; breaking changes go to `/api/v2` side by side; a deprecated route returns `Deprecation` and `Sunset` headers for at least 90 days; an OpenAPI diff (`oasdiff`) runs in CI against a committed `openapi.json`.

1.5 Idempotency: `common/idempotency.service.ts` and the `Idempotency-Key` CORS header exist. Extend to admin import commit and feed sync (job key = feed + window).

1.6 Transactions and locking: conditional decrement in the caller's transaction (`inventory.service.ts:132`), `FOR UPDATE` on set-to adjustments (`inventory.service.ts:241`), guarded `updateMany` plus row locks on orders and payments (`orders/order-transitions.ts:43,66,70`). This is the right pattern. Residual risk: deadlock when an order has several lines; sort lines by (productId, variantId) before decrementing (verify in `inventory.service.ts:132-170`) and set `lock_timeout` and `statement_timeout` on the connection.

1.7 Money: DB is `Decimal(12,2)` Taka (never Float, `schema.prisma:4`), code converts to integer paisa with `toPaisa` before arithmetic, JSON exposes Taka numbers. So "integer paisa" is true in code, not in the DB or the API. Float touch points, all at the edges: `dto/admin-catalog.dto.ts:75` accepts a JS `number` (max 2 decimals, then `takaToPaisa`), `products.service.ts:173-174` `Number()` on min/max price filters. No float money arithmetic was found. For imports take money as decimal strings.

1.8 Time zones: `Timestamptz(3)` in UTC; the dashboard buckets with `AT TIME ZONE 'Asia/Dhaka'` (`admin-dashboard/dashboard.service.ts:78`). Good. Rule: persist UTC, convert to Asia/Dhaka only at the edge; scheduled jobs name the zone explicitly.

1.9 Pagination: `common/pagination.ts` returns `{ items, total, page, pageSize }`. Fine for admin; add keyset cursors for public product lists beyond ~10k rows, audit logs and the outbox. Every `pageSize` must have `@Max` (rule 6 in the briefing).

1.10 Background jobs (largest structural gap):
- `mail/mail.service.ts:41-70` writes the outbox row and then delivers inline during the request. A FAILED row is never retried (no worker; `attempts` only incremented once). A slow SMTP provider slows checkout and a transient failure loses password-reset and order mails.
- `stock-alerts.service.ts` enqueues inside the stock transaction (good transactional outbox) but relies on the same inline send.
- No abandoned-cart job exists.
Design: Postgres as the first queue (`SELECT ... FOR UPDATE SKIP LOCKED` on `email_outbox` with `next_attempt_at`, exponential backoff, dead-letter after 8 tries), run as a second process (`node dist/worker.js`) from the same image. Introduce BullMQ on the existing Redis only when delayed jobs at volume are needed (abandoned cart, feed fan-out, image mirroring). No Kafka or RabbitMQ.

1.11 Observability: pino with request id (`common/request-id.ts`, `logger.config.ts`), `/health` and `/health/ready`. Missing: metrics (`prom-client` or OpenTelemetry: rate, latency by route template, 5xx, queue depth, oldest PENDING outbox row, DB pool wait), tracing (OpenTelemetry for http, pg, ioredis), alerting (5xx rate, p95, readiness failing, outbox age over 10 min, backup age, disk), error tracking (Sentry). Confirm pino `redact` covers cookie, authorization, password, token, phone, email.

1.12 Will 1,000 simultaneous visitors crash it? Static analysis says: not because of the code, but it must be proven.
- Visitors mostly hit the Next storefront; catalogue pages use `cacheComponents` and a cached API read path, so 1,000 browsers are not 1,000 DB queries.
- Protections present: Redis-backed global throttler per client IP (`app.module.ts:41-48`, `common/client-ip.ts`), a shared internal bucket for the Next server (`THROTTLE_INTERNAL_LIMIT=3000`, `app.config.ts:95`), keep-alive timeouts above proxy values (`app.setup.ts:46-49`), resilient throttler storage (Redis outage does not take the API down).
- Risks: wrong `TRUST_PROXY` puts all users in one bucket (D14, only warned); a single default Postgres pool; unindexed ILIKE in admin search; a single API container; and the real ceiling today is the owner's PC uplink and the tunnel.
- DDoS: app throttling does not stop volumetric attacks. Put Cloudflare in front with WAF managed rules, bot fight mode, rate rules on `/api/v1/auth/*`, checkout and order tracking, and "Under attack" as break-glass.
- Test plan: k6 with three profiles on a staging stack (never the live containers): browse 1,000 VUs for 5 minutes; checkout 50 VUs against 5 units of stock (exactly 5 orders, no oversell); login 20 VUs (Argon2 cost). Pass: browse p95 under 500 ms, 0 oversold, 0 5xx.

## 2. Database

- 45 models, Postgres 17, 4 migrations. Hot paths are indexed (orders by user/status/createdAt, outbox, trigram product names, audit).
- Index gaps against real queries: `orders-admin.service.ts:72` `customerEmail contains` (trigram GIN or switch to exact match); `promotions/coupon.service.ts:91` case-insensitive email equals (index on `lower(customer_email)`); `orders.service.ts:284` guest-order claim (partial index `WHERE user_id IS NULL` on email); `email_outbox` needs `(status, next_attempt_at)` once retries exist; SKUs must be upper-cased on write so uniqueness is case-insensitive before the SKU-upsert import.
- Soft deletes: only `products.deleted_at` (`schema.prisma:407`) plus one other model (line 166). Policy: soft delete catalogue entities and anything referenced by orders; never hard delete orders or payments; erase PII by anonymisation and keep totals.
- Audit trail: `audit_logs` has actor, ip, user agent, entity, metadata (`schema.prisma:1223+`), written in the same transaction for stock changes (`inventory.service.ts:271`). Add: revoke UPDATE and DELETE on `audit_logs` for the app role.
- Zero-downtime migrations: expand/contract only. Additive nullable columns or constant defaults; backfill in batches by a job; NOT NULL in a later release; indexes `CONCURRENTLY` as a documented manual or hand-edited step (not inside Prisma's transaction); no column renames; `migrate deploy` runs in the one-off migrate image before the new API starts and the previous API version must still work against the new schema.
- Backup and restore: `engineering/BACKUP_AND_RECOVERY.md` exists. Required: automated nightly dump plus WAL archiving (PITR) on a managed host, encrypted off-box copy, 30/12/12 retention, a monthly restore drill into a scratch DB with row-count and checksum comparison, logged with date and duration (target RTO 1 h, RPO 15 min).
- Read replica path: nothing needed now. Keep reads behind services so a second read-only client can serve admin reports and catalogue lists; never for cart, checkout or order confirmation (replication lag).
- PII and retention: orders hold name, phone, email, address; audit logs hold IP and user agent; `email_outbox` keeps full bodies including reset links (`mail.service.ts:42-50`). Purge or blank token-bearing outbox bodies after SENT and all bodies after 30 days; truncate audit IPs after 90 days; anonymise guest-order PII after a retention period the owner confirms (UNCONFIRMED; check Bangladesh data-protection law with a lawyer). Secrets (payment tokens, supplier keys) are never stored in clear in the DB.

## 3. Demo mode versus real mode

3.1 How it works today
- Frontend: `src/config/app-mode.ts:7` sets `APP_MODE` from the build-time constant `NEXT_PUBLIC_APP_MODE`; anything other than the exact string `production` is demo (default demo).
- `src/services/catalog.service.ts:56-60` in demo mode loads the DummyJSON feed (`services/remote/dummyjson.ts`) and falls back to bundled mock data (`catalog.service.ts:42-44`); in production it calls the NestJS API or serves an empty catalogue (`catalog.service.ts:28-36`).
- `src/config/demo.ts`, `src/config/promotions.ts`, `src/lib/coupons.ts` and about 30 components branch on `IS_DEMO`.
- Backend: `prisma/seed.ts` is reference data for every environment; `prisma/seed-dev.ts` imports `src/data`, `demo-photos.ts` and synthetic `*@example.test` accounts, guarded only by `NODE_ENV === "production"` (`seed-dev.ts:153`).
- `next.config.ts:16,36-37` allows `cdn.dummyjson.com` and `images.pexels.com` in CSP `img-src` and `remotePatterns` in all builds.

3.2 Every place demo data can reach production
1. `deploy/local-tunnel/compose.yml:81-109`: the live stack runs `NODE_ENV=development npm run db:seed:dev` when `SEED_DEMO_CATALOGUE` is `true` or `force`. The seed guard is bypassed by design in the live stack, and `force` resets demo account passwords.
2. `src/config/app-mode.ts:7`: any build without the variable, or with a typo such as `prod`, silently becomes demo. `next dev` and CI default builds are demo.
3. `docker-compose.yml:119-120` `seed` profile mounts `src/data` and can run against any `DATABASE_URL`; the guard trusts `NODE_ENV`, which the operator controls.
4. Synthetic `*@example.test` accounts (passwords from env, `seed-dev.ts:370-371`) stay in the DB after the demo phase.
5. Demo products keep DummyJSON and Pexels image URLs, and `next.config.ts` and the CSP keep allowing those hosts in production.
6. `IS_DEMO` branches that simulate behaviour (`src/components/checkout/checkout-view.tsx`, `order-success.tsx`, `src/hooks/use-orders.ts`) must be provably absent from production bundles.

3.3 Hard guard, build time
- Make the mode parse strict: accept only `demo` or `production`, throw on anything else during `next build`.
- `scripts/verify-build-mode.mjs` in `prebuild`: if the target is production (`NEXT_PUBLIC_DEPLOY_TARGET=production`, set by the Dockerfile and deploy workflow) require `NEXT_PUBLIC_APP_MODE=production`.
- Post-build CI check: grep `.next/` for `DEMO_TESTIMONIALS`, `cdn.dummyjson.com`, `images.pexels.com`, `example.test` and fail on any hit in a production build. Add a Vitest asserting `IS_DEMO === false` under `NEXT_PUBLIC_APP_MODE=production`.
- Make image hosts in `next.config.ts` and CSP `img-src` conditional on demo mode; production allows only the own media origin or CDN.

3.4 Hard guard, runtime
- Backend `DATA_PROFILE` (`demo|real`) mirrored in a `system_flags` row `data_profile`. In `NODE_ENV=production`, boot refuses when the profile is `demo` unless `ALLOW_DEMO_IN_PRODUCTION=I_UNDERSTAND`; `/health/ready` runs the same check.
- Mark demo rows: `products.source` enum (`MANUAL|IMPORT|FEED|DEMO`) and `users.is_synthetic`. When `DATA_PROFILE=real` the public catalogue query excludes `DEMO`. Readiness fails if any ACTIVE demo product, synthetic user, or demo image host exists after cutover.
- Frontend server code throws (does not fall back) if production mode receives a product with `source=DEMO` or a demo image host.
- Refuse `PAYMENT_PROVIDER=sandbox` and the outbox mail transport in production (1.3).

3.5 Seed guard
- `seed-dev.ts` must refuse unless all hold: `NODE_ENV` is not production; the `DATABASE_URL` host is localhost, 127.0.0.1, ::1, `host.docker.internal` or `db`, and the database name matches `^kb_(dev|test|a\d+|qa)`; `data_profile` is not `real`. A flag `--i-know-this-is-not-production` exists for staging only and writes `data_profile=demo`.
- Delete the `NODE_ENV=development` override at `deploy/local-tunnel/compose.yml:107` after cutover; move the demo seed to a compose profile `demo-seed` that is not part of the default `up`.
- `seed.ts` stays safe everywhere (idempotent, no demo content); add a test asserting it creates no product rows.

## 4. Real data plan

See `engineering/REAL_DATA_MIGRATION_PLAN.md`.

## 5. AI-generated-code risks (concrete findings)

| # | Finding | Where | Action |
|---|---|---|---|
| A1 | Three money helper copies with different edge behaviour (more-than-2-decimals rejected in one, silently truncated in another, `-0` handling differs) | `backend/src/common/money.ts`, `backend/src/modules/catalog/domain/money.ts:9-40` (comment: "kept local so A04 has no hard dependency"), `backend/src/modules/checkout/domain/totals.ts:8-30` | Delete the two local copies, import `common/money.ts`, one test file, lint ban on `.toFixed(` outside it |
| A2 | Outbox suggests a queue, code sends inline: doc and code drift | `backend/src/modules/mail/mail.service.ts:41-70` | Worker (1.10); fix `ARCHITECTURE.md` |
| A3 | Demo guard only on `NODE_ENV`, bypassed by compose | `backend/prisma/seed-dev.ts:153`, `deploy/local-tunnel/compose.yml:107` | Section 3 |
| A4 | Admin image URL accepts any `https://` host: storefront cannot render it (allow-list) and visitor IPs leak to third parties | `backend/src/modules/catalog/dto/admin-catalog.dto.ts:27` | Own media origin only; remote images only via mirroring |
| A5 | Production hardening warns instead of failing | `backend/src/app.setup.ts:62-66`, `backend/src/config/app.config.ts:213` | Production profile validation (1.3) |
| A6 | Skipped suites guard real behaviour (Redis limiter, rate limits) | `backend/src/modules/orders/track-limiter.spec.ts:46`, `backend/test/qa/qa-rate-limit.e2e-spec.ts:31`; SSLCommerz live `backend/test/sslcommerz-live.e2e-spec.ts:22` stays opt-in | Run the first two in CI with a Redis service |
| A7 | Heavily mocked unit tests prove wiring, not behaviour | `communication.spec.ts` (6 mock uses), `auth/rate-limiter.spec.ts` (5), `settings/settings.spec.ts` (4), `auth/session.service.spec.ts` (4) | Cover with real-Postgres e2e; mock only network edges; Stryker on `domain/` folders |
| A8 | Unindexed case-insensitive search | `backend/src/modules/orders/orders-admin.service.ts:72` | Section 2 |
| A9 | No concurrency test for stock | `backend/test/orders.e2e-spec.ts` | 20 parallel checkouts for 5 units, expect exactly 5 |
| A10 | Docs drift: 30+ files in `engineering/`, many per-agent status logs | `engineering/` | One owned doc set; generate API docs from `/api/docs-json` and diff in CI; archive status logs |
| A11 | Unpinned deps while the rest are pinned | `backend/package.json` (`pino ^10`, `pino-http ^11`, `reflect-metadata ^0.2`) | Pin; grouped weekly Dependabot (exists) |
| A12 | No unhandled-rejection handler | `backend/src/main.ts:17-19` | Log and exit so the orchestrator restarts |

Test-quality scan: every spec file in `backend/src` and `backend/test` contains `expect(`; no assertion-free file was found (scan is file level, not per test).

Cleanup order: A1, A3, A5, A4, A2, A6, A9, A7, A12, A11, A10, A8.

## 6. Future-proofing: from the owner's PC to a real host

| Concern | Today | Target |
|---|---|---|
| Postgres | local/embedded container | Managed Postgres 17 with PITR (Neon, Supabase, Railway, or a VPS with pgBackRest); only `DATABASE_URL` changes |
| Media | `LocalDiskMediaStorage` (`media-storage.ts:19`) | `S3MediaStorage` (R2/S3/B2) behind the existing 3-method `MediaStorage` interface, plus CDN |
| Edge | Cloudflare tunnel | Cloudflare proxy, cache rules for `/_next/static` and `/media`, WAF, bot and rate rules |
| Secrets | `.env` files on disk | Secret manager (Doppler, Infisical, cloud) with a rotation runbook; `docker history` check in CI |
| Compute | compose on a PC | 2+ stateless API replicas behind a load balancer, one worker, Next on a container host (needs S3 media first) |
| Redis | `kb-redis` container | Managed Redis with TLS (throttling, then queue) |
| CI/CD | `ci.yml` lint, types, tests, e2e, `npm audit` (line 310); manual `deploy.yml` | Add CodeQL, gitleaks, Trivy image scan, dependency-review, SBOM, OpenAPI diff, dependency-cruiser, k6 smoke; migrate-then-rollout with automatic rollback on failed readiness |
| Observability | pino to stdout | Log store, Sentry, uptime probe, status page, phone alerts |
| Containers | non-root `USER node`, healthchecks (good) | read-only root fs, dropped capabilities, pinned base digests |

Roadmap

| Phase | Content | Effort |
|---|---|---|
| P0 before any real customer data | Demo guards (3.3-3.5), production profile validation, remove seed bypass, restrict image hosts, unhandledRejection, money consolidation, CodeQL, gitleaks, Trivy | M (3-5 days) |
| P1 real catalogue | Admin CRUD hardening, CSV import/export, bulk stock, `source` column, SKU normalisation, section 2 indexes | L (1.5-2 weeks) |
| P2 reliability | Worker with Postgres queue, retries, dead-letter, abandoned-cart and back-in-stock jobs, outbox PII purge, metrics, tracing, alerts, nightly k6 | L (2 weeks) |
| P3 hosting | Managed Postgres, backups and restore drill, S3 media and CDN, secrets manager, WAF, 2 replicas, staged deploy and rollback | L (2 weeks) |
| P4 supplier feed | Adapter, mapping, sync job, price and stock rules, image mirroring, kill switch, admin sync view | L (2-3 weeks) |
| P5 scale and compliance | Read replica, keyset pagination, search engine if catalogue exceeds 50k, retention jobs, pen test, DR drill twice a year | M-L (ongoing) |

## 7. Top ten risks (ranked)

1. Live compose runs the demo seed with the production guard bypassed: `deploy/local-tunnel/compose.yml:107`.
2. Seed guard checks only `NODE_ENV`: `backend/prisma/seed-dev.ts:153`.
3. Mail sent inline, FAILED never retried, no worker: `backend/src/modules/mail/mail.service.ts:41-70`.
4. Production misconfiguration only warns: `backend/src/app.setup.ts:62`, `backend/src/config/app.config.ts:213`.
5. Lenient app-mode parse, a typo becomes demo: `src/config/app-mode.ts:7`.
6. Admin image URL accepts any https host: `backend/src/modules/catalog/dto/admin-catalog.dto.ts:27`.
7. Local-disk media blocks multi-instance hosting: `backend/src/modules/media/media-storage.ts:19`.
8. Three diverging money helper copies: `backend/src/modules/checkout/domain/totals.ts:8`, `backend/src/modules/catalog/domain/money.ts:9`.
9. Unindexed case-insensitive email queries: `backend/src/modules/orders/orders-admin.service.ts:72`, `backend/src/modules/promotions/coupon.service.ts:91`.
10. No SAST, secret scan or image scan in CI, only `npm audit`: `.github/workflows/ci.yml:310`.
