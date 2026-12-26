# QA report: Features v2 + hardening round (Agent 09)

Date: 2026-12-24. Tree: `C:\Project\kb-features-v2` (wip/features-v2, uncommitted changes from several agents). QA only: no product code changed, no commit, no push, no deploy.
All runs used a fresh snapshot copy of the tree (real node_modules copy, snapshot-only `turbopack.root`), taken at the start of this run. Later tree edits are not covered.
Previous runs: 2026-12-24 morning run (NO-GO: SSLCommerz sandbox and Redis rate limits not run). Both gaps are closed in this run; this file replaces that report.

## Results

| # | Check | Result | Counts / evidence |
|---|---|---|---|
| 1 | Production build, dead API (`API_INTERNAL_URL=http://127.0.0.1:4999`) | PASS | exit 0, 0 cache-miss warnings (121 expected `fetch failed` prerender lines) |
| 2 | Migrations on fresh DB (5 migrations incl. `20261224090000_hardening_indexes`) | PASS | `migrate deploy` ok; `migrate diff --from-migrations` and diff against the migrated DB: "No difference detected" (exit 0) |
| 3a | Backend typecheck / lint | PASS | exit 0 / exit 0 |
| 3b | Backend unit | PASS | 43 suites: 480 passed, 2 skipped, 0 failed |
| 3c | Backend e2e, alpha order | PASS | 15 suites passed (1 skipped = SSLCommerz live, opt-in): 211 passed, 2 skipped, 0 failed |
| 3d | Backend e2e, reverse order | PASS | identical: 211 passed, 2 skipped, 0 failed |
| 3e | hardening-orders / hardening-auth / hardening-data | PASS | 13/13, 8/8, 9/9 |
| 3f | commerce-v2 / client-ip | PASS | 16/16, 7/7 |
| 3g | QA contract suite (`test/qa`) | PASS | 42 passed, 4 skipped (rate limits are opt-in), 0 failed |
| 3h | Rate-limit suite, `QA_RATE_LIMITS=1`, Redis DB 13 | PASS | 4/4 (was blocked by the DB-13 guard before) |
| 4 | SSLCommerz live sandbox spec (user's sandbox credentials, env only, not printed) | PASS | 2/2 passed against the real sandbox |
| 5 | Frontend typecheck / eslint / Vitest | PASS | exit 0 / exit 0 / 43 files, 326 tests |
| 6 | Playwright, 4 projects (own stack, production mode) | PASS | 251 passed, 25 skipped, 0 failed, 0 flaky (7.4 min). axe: 72 results, all pass |
| 7 | Live probe: 60 wrong-password logins, 60 emails, one IP | PASS | 30x401 then 30x429 (first 429 at attempt 31, `AUTH_IP_FAILURE_LIMIT` 30) |
| 8 | Live probe: account lockout | PASS | 10 failures from 10 different IPs, 11th login with the RIGHT password: 429, Retry-After 900 |
| 9 | Live probe: staff session policy | PASS | stored idle expiry 8.00 h, absolute 7.00 d; a staff session unused 9 h (legacy 29 d expiry) gets 401 |
| 10 | Live probe: email change | PASS | no password 400, wrong password 400, name-only 200, right password 200 |
| 11 | Live probe: idempotent replay | PASS | replay returns 201 with a NEW accessToken; the stored `idempotency_keys` row contains neither token |
| 12 | Live probe: open-orders-per-phone cap | PASS | 201,201,201 then 429 `ORDER_LIMIT_REACHED` (same phone, different IP/email) |
| 13 | Live probe: order spam from one IP | PASS | 10x201 then 4x429 |
| 14 | Live probe: per-phone attempt cap | PASS | 6 attempts pass validation (422), attempts 7-9: 429 |
| 15 | Production boot guards | PASS | `APP_URL=http://localhost:3000`: exit 1 listing the problem; `APP_URL=https://example.test` + `COOKIE_SECURE=true`: boots, `/health/ready` 200 (also the mode of the whole load test) |
| 16 | Seeds | PASS | `seed.ts` with `NODE_ENV=production SEED_ADMIN_EMAIL=admin@example.test` refuses; `seed-dev.ts` without `SEED_DEMO_CATALOGUE=1` refuses |
| 17 | `docker compose config` (throwaway env, `.env.live` not opened) | PASS | docker-compose.yml, docker-compose.test.yml, deploy/docker-compose.prod.yml, deploy/local-tunnel/compose.yml: all exit 0 |

Load and abuse results: see `LOAD_TEST_REPORT.md`.

## Findings

- **LT-001 (capacity, high):** the Next web process (single `next start`) is the bottleneck: at 500 virtual users web page p95 is 5 to 20 s and 1.5 % of API calls are shed; its memory reaches 0.7 to 1.1 GB, above the 768 MB container limit of `deploy/local-tunnel/compose.yml` (OOM-kill risk).
- **LT-002 (capacity, medium):** `GET /products?category=...` is shed with 5xx for about 8 % of requests even at 200 users (DB pool queue over `DB_POOL_QUEUE_MAX`); the query cost or the pool size needs a look.
- **ENV-001 (low, environment):** the embedded Windows Postgres has `TimeZone=Asia/Dhaka`; the API writes timestamps shifted by the UTC offset (round-trips inside the app, but raw SQL `now()` comparisons differ by 6 h). Docker Postgres is UTC, so the live stack is not affected; set `timezone=UTC` on any non-UTC database.
- Probe script `loadtest/probe-hardening.mjs` compensates this skew; nothing else in the product was changed.

## Verdict: see the final report (functional GO; capacity NO-GO against the stated 1000-user criteria without caching or more web capacity).

## Cleanup

Snapshot deleted (it held real copies, no junctions); real `node_modules` verified intact (453 and 556 entries). Throwaway DBs `kb_test_qa_*` and `kb_test_load_1` dropped; `kb_a09` kept; Postgres not stopped. Redis: only DB 13, flushed at the end. Ports 4150, 3250, 4161, 4109, 3209: no listener. Not touched: kroybela.dpdns.org, `kroybela-live-*`, ports 3000/3390, `.env.live`.
