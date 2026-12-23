# Resume point (TL, 2026-12-23 ~11:30 Dhaka)

Owner asked to save everything and stop. Work is paused on request. Nothing is committed beyond the last pushed commit (2674437 on feature/fullstack-foundation, PR #1).

## Resumed 2026-12-23 (afternoon)
- TL: services up (Postgres 54329, Redis), dead-API build OK after A07 header change, full-stack E2E fixed locally (not committed).
- Agents 01, 05, 06, 07, 08, 09, 10 relaunched from their status files. Owner decisions still open: SSLCommerz credentials/routing, shipping fee + VAT, BUG-043 font weight, BUG-001 Next upgrade, compose volumes.

## PAUSED 2026-12-23 evening: features v2 (owner: "feature gulo save kore stop koro, pore start korbo")
- Live (https://kroybela.dpdns.org) gets only font + photos + IPN fix: commit 74605a1 on feature/fullstack-foundation (local, not pushed; 06842a4 is the last pushed commit).
- ALL paused v2 work is on the LOCAL branch `wip/features-v2` (commit 984077e, not pushed). It also contains the font/photos/IPN changes, so merging it later onto feature/fullstack-foundation is straightforward.
- Plan and API contracts: engineering/FEATURES_V2.md. Exact per-agent resume points are in the WIP branch: engineering/status/agent-05.md, -06, -07, -08, -12, -13, -14 (sections "Features v2" / "PAUSED").
- State at pause:
  - A14 (commerce backend): migration 20261223150349_features_v2_commerce (stock_alerts, DAILY_DEAL campaign type, coupon first_order_only + is_public) applied ONLY to kb_a14 and kb_a05. #2 first-order rule enforced (WELCOME10 seed not done); #16 stock-alerts module written but not registered/wired; #10, #14, #15, #19 not started.
  - A05 (orders): #17 cancel and #18 invoice done with e2e; #19 risk flags done except one failing e2e (likely test address). Docs/requests not written.
  - A06 (admin): settings v2 + public /content/site fields done (tests pass); dashboard top-products done; other admin screens not started; qrcode-generator dependency added. A06 e2e wipes kb_a06 (reseed before browser checks).
  - A07 (motion): most effects coded, none browser-checked; ViewTransition wrapper untested (remove if it hurts LCP/CLS); one countdown test fails.
  - A08: cache-miss build warning FIXED in src/lib/api/catalog.ts (WIP branch only); getSiteInfo extended; API client for v2 done; QR encoder unverified; #15-#18 UI not started.
  - A12: components for #1, #5, #6, #7 written but not mounted; #2, #3, #8 logic only; #4 not started.
  - A13: #11 quick view and #12 gallery done (not browser-checked); #9, #10, #14 half; #13 gift finder not started.
- To resume: `git switch wip/features-v2` (or merge it into feature/fullstack-foundation), restart embedded Postgres if needed, apply the A14 migration to each agent DB that runs the API, then relaunch the agents from their status files. Then A09 QA, then A11 redeploy.

## Per agent
| Agent | State | Resume with |
|---|---|---|
| 01 Foundation | Redis module (RedisService, REDIS_URL, throttler storage) in progress; status in engineering/status/agent-01.md | finish RedisModule, then .env.example keys for A03 (COOKIE_DOMAIN, SESSION_*, SMTP_*, MAIL_FROM, ADMIN_*) |
| 02 Database | DONE (schema v3) | - |
| 03 Auth | DONE (Redis limiter, CrossSiteCallback, 104 unit + 28 e2e) | - |
| 04 Commerce | DONE | - |
| 05 Orders/payments | SSLCommerz sandbox provider + campaign restock + CART_INVALID follow-up in progress | engineering/status/agent-05.md |
| 06 Admin | remaining screens, e2e/admin specs, guide | engineering/status/agent-06.md |
| 07 Perf | mobile LCP work, measurements | engineering/status/agent-07.md |
| 08 Integration | tests, real-API verification, storefront verify-email/reset-password pages | engineering/status/agent-08.md |
| 09 QA | full E2E, regression comparison, coverage, DEFECTS.md | engineering/status/agent-09.md |
| 10 DevOps | Redis in compose/CI, compose stack verification, final security pass | engineering/status/agent-10.md |

## Infrastructure state
- Docker Desktop running; Redis container `kb-redis` (127.0.0.1:6379) left running (TL).
- Embedded Postgres on 54329 is stopped by TL (data kept in backend/.pgdata; restart: `cd backend && node scripts/dev-db.mjs`).
- Open decisions/blockers: engineering/BLOCKERS.md (B2 payment credentials, B3 shipping/VAT, B7 SSLCommerz sandbox credentials).

## To resume
Tell the TL "start" (or "resume"). TL then restarts Postgres, checks Redis, and re-activates the agents above from their status files.

## Agent 06 final (stopped, saved)
- Backend modules done (admin-dashboard, settings, content, communication, audit viewer); 33 unit + 12 e2e passed before Prettier ran, re-run needed.
- Admin UI screens written; browser-checked: login, dashboard, products, settings, content, communication, administration. NOT yet browser-checked: categories, brands, inventory, order detail, customers, marketing, edit dialogs.
- Playwright e2e/admin: 4 of 5 pass. Fix first: product test `getByLabel("বিবরণ")` also matches "SEO বিবরণ" -> use `{ exact: true }`.
- ADMIN_DASHBOARD_GUIDE.md not written.
- Cross-agent items raised by A06:
  - A08: storefront stores call cart/address/wishlist on admin pages; needs storefront page for `/newsletter/confirm?token=`.
  - A04: reads `lowStockThreshold` setting (removed from whitelist; falls back to 5) — align.
  - A04: category/brand forms cannot clear an image/logo (DTO rejects null).
  - A02 seed: two setting keys now ignored — remove.
  - A05: no endpoint to set payment status manually; UI shows it read-only (OK, confirm intent).
  - Unexplained: `kb_session` cookie vanished in browser while the DB session stayed valid (not reproduced) — A03/A08 to investigate.
- Agent 06 may have used parallel fork helpers for products/categories/brands/inventory and orders/customers/marketing screens: review those files for duplication before resuming.

## Agent 08 final (stopped, saved)
- Built and checked against real API (kb_a08): API layer, cache refresh route, proxy, auth (no localStorage), account, cart (server source of truth, hasIssues blocks checkout), wishlist, checkout (quote, idempotent orders, redirectUrl), success page (API only), track/contact/newsletter/review/campaigns/site content.
- Verified: tsc + eslint clean for its files; Vitest 138/138; production build passes against its API.
- NOT done: engineering/FRONTEND_INTEGRATION_REPORT.md, engineering/contracts/frontend-adapter.md; browser check of success page after sandbox payment (order KB-261223-9X5KKD on kb_a08 still PENDING).
- Unexplained: session and cart cookies vanished after login in one browser run (second run fine) — investigate.
- Defects to route:
  - A01/A05: API sends Referrer-Policy no-referrer -> browser sends Origin: null from sandbox form POST -> A03 CSRF returns 403 ORIGIN_MISMATCH. API-served HTML forms need same-origin or strict-origin-when-cross-origin.
  - A05: FixedWindowLimiter called with wrong args in orders.controller.ts -> POST /orders/track returns 500 ("this.now is not a function"). Note: A03 changed FixedWindowLimiter to an alias — recheck signature.
  - A07: newsletter success text should say confirmation email sent; switch FlashSaleSection to getFlashSaleWindow(), footer/header business info to getSiteInfo(); product card, mega menu, home showcase use static CATEGORIES whose ids differ from API.
- Shared edit: `returned` label added to src/lib/orders.ts (SHARED_EDITS.md).

## Agent 09 final (stopped, saved; details in engineering/status/agent-09.md STOPPED section)
- Results: root Vitest 95/95; backend unit 295/295; backend e2e all-in-one 81/86 (5 fail = FS-002); API contract 42 pass, 4 skipped (opt-in rate limits); rate limits in-memory 4/4, Redis 4/4 (3 runs); E2E demo chromium projects 42 pass, 4 fail, 58 skipped; full-stack E2E stopped at 16 pass, 4 fail (not analysed).
- Not run: full-stack E2E on firefox/webkit/chromium-mobile; regression pipeline (stopped at step 11 of ~70; resume with node fullstack-pipeline.cjs then compare-results.cjs); final coverage; SSLCommerz sandbox journeys; compose stack; release recommendation.
- Open defects (engineering/DEFECTS.md):
  - FS-001 (Low, A07): header cart link fails WCAG 2.5.3 when the cart has items.
  - FS-002 (Medium, A03, maybe A01 helper): running all backend e2e together fails because earlier suites empty role tables that users.e2e needs. CI avoids it by ordering and re-seeding.
- Rate-limit Redis suite now clears DB 13 before running.
- Resume steps: run npx playwright test (4 projects); run fullstack-pipeline + compare; re-test FS-002; finish coverage and release recommendation.

## Agent 01 final (stopped, saved; see engineering/status/agent-01.md "Next (on resume)")
- Redis DONE: REDIS_URL required in production (startup fails without it), optional elsewhere (warning + in-memory); RedisModule/RedisService in backend/src/common/redis (client: Redis | null, background connect, 1 s command timeout, clean shutdown); rate limits shared via Redis with per-request in-memory fallback; /health/ready reports Redis up/disabled, 503 when configured but unreachable; THROTTLE_KEY_PREFIX; createTestApp uses a random key prefix per app.
- Verified: unit 322/322 (30 suites); foundation + foundation-redis e2e 31/31.
- Not finished: all-module run with Redis DB 15 had 4 suites failing to load (A05 was mid-edit in payments.controller.ts: "IsOptional is not defined"); rerun on DB 15 only. Auto mode blocked clearing Redis DB 14 — keep to DB 15 for tests (note: A09 uses DB 13, A03 uses DB 14 — reconcile).
- .env.example keys for A04/A05 added; kb_a01 at schema v3.

## Agent 05 final (stopped, saved; see engineering/status/agent-05.md)
- Done in code: campaignId on order items + soldCount restore on cancel; CART_INVALID when cart hasIssues; Redis track-order limiter (orders/track-limiter.ts, falls back to memory); REAL SSLCommerz sandbox provider (session, validation, query, refund; live host only with SSLCOMMERZ_SANDBOX=false AND SSLCOMMERZ_ALLOW_LIVE=true; store password never logged).
- Security: confirmation only through server-side validation (valid status, tran_id, BDT, amount); risk_level=1 held AUTHORIZED until staff acceptRisk; refund pending until SSLCommerz confirms; webhook payment lookup now trusts the provider transaction reference, not a body payment id (fixed a forged-IPN path); browser return route = @Public + @CrossSiteCallback, reads only tran_id/val_id, 303 redirect.
- Tests: unit 69/69; e2e orders 35/35; forged-return/IPN tests pass; live sandbox spec skips without credentials (SSLCOMMERZ_LIVE_SANDBOX=1 to run).
- Not done: engineering/PAYMENTS.md and api-orders.md SSLCommerz sections; .env.example keys (SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD, SSLCOMMERZ_SANDBOX, SSLCOMMERZ_ALLOW_LIVE, PAYMENT_CALLBACK_BASE_URL) not filed; Redis limiter not run against real kb-redis.
- Decision needed (product): storefront card/bKash/Nagad choices still go to disabled providers; only paymentMethod "sslcommerz" reaches SSLCommerz. Confirm routing.
- Owner action when resuming: put sandbox credentials in backend/.env (owner-only), then SSLCOMMERZ_LIVE_SANDBOX=1 jest sslcommerz-live spec; a full check needs one manual payment via a tunnel.
- Cross-agent: A08 must send paymentMethod "sslcommerz" once routing is decided.

## Agent 10 final (stopped, saved; resume list in engineering/status/agent-10.md)
- Delivered: web + API Dockerfiles (non-root, healthchecks; API migrate target separate, no migrate on boot); .dockerignore x2; docker-compose.yml (Postgres 17 UTF8, Redis 7.4 not host-published, migrate/seed/test profiles, api, web, SSLCommerz vars); docker-compose.test.yml; deploy/docker-compose.prod.yml; ci.yml (Redis service, UTF8 DB, test:db, seeds, QA suites); deploy.yml manual-only and stops at preflight unless DEPLOY_ENABLED=true; dependabot.yml; backup/restore/healthcheck/deploy scripts; db-roles.sql; monitoring examples; docs (LOCAL_SETUP, ENVIRONMENT_VARIABLES, CI_CD, DEPLOYMENT, BACKUP_AND_RECOVERY, SECURITY_REVIEW pass 1); root .env.example rewritten.
- Verified locally: compose config passes for all three files; web, api and migrate images build; compose stack ran (db + redis healthy, migrate exit 0, api healthy, /health/ready shows db and redis up, web home 200); CI DB steps on kb_a10 (migrate, drift check, seed twice, test:db 25/25); backup/restore/roles tested on throwaway DBs.
- Not done: security pass 2 write-up and DEFECTS entries (draft in status file); the Docker seed profile and containerised tests; GitHub workflow runs; SSLCommerz variable names (A05 to confirm).
- Defects to file:
  - FS-101 High (A08 + A01): behind the Next proxy the API loses the real client IP (no X-Forwarded-For from rewrites; server calls forward only cookie). With TRUST_PROXY=false all rate limits become one shared bucket, so one user can lock out everyone. Found by reading code; not confirmed at runtime.
  - FS-102 Low (TL): every NEXT_DIST_DIR build adds .next-* lines to tsconfig.json. Remove them after builds (A10 removed its own and logged it).
  - FS-103 Low: runtime API image includes the prisma CLI (peer dependency of @prisma/client), bringing 4 high npm advisories, none reachable at runtime.
- Volumes kroybela_pgdata and kroybela_uploads still exist; remove with `docker compose down -v` if unwanted.

## Agent 07 final (stopped, saved; see engineering/status/agent-07.md)
- Done: rating stars as one masked element (home HTML 54.3 -> 46.9 KB gz; 102-screenshot pixel diff ~1px at cut edge); LCP unchanged within noise (3.73/3.09 -> 3.13/3.10 s); site-header renders immediately again (Suspense removed from header; mobile menu gets categories as promise; mega menu keeps its own boundary); tests site-header.test.tsx and mobile-navigation-sheet.test.tsx; vitest 147/147; root tsc exit 0.
- CRITICAL conflict with TL CI fix (2674437): A07 removed the Suspense wrapper around SiteHeader in (shop)/layout.tsx and src/app/not-found.tsx. The production build with API_INTERNAL_URL pointing at a dead port is UNVERIFIED after this change. Before merge: run that build; if it fails, restore the Suspense wrappers (SiteHeaderFallback) and find another way to keep the header build-safe.
- Not built yet: src/app/(shop)/not-found.tsx and src/components/shared/not-found-content.tsx (without them every page ships a second header/footer copy in page data). Status code and bytes of 404 not confirmed.
- Font weights (BUG-043): 400/500/600/700 shown on first screen; weight 800 used but no font file (browser fakes bold). No typography change; removing a weight needs owner approval.
- BUG-001: next and eslint-config-next 16.5.3 available (installed 16.5.1); upgrade is owner's call.
- Not done: Lighthouse comparison of three variants (current / header fix / header fix + hero not in Suspense + no (shop)/loading.tsx — the last one loses skeleton on in-app navigation and risks layout shift, not applied); responsive, scroll-restoration, a11y and cross-browser re-run; engineering/PERFORMANCE_REPORT.md; category grid is a dynamic Suspense section revealed 300 ms+ after first paint (A08 must be told).
