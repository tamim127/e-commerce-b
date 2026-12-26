# Agent ownership (exclusive write access)

Shared working directory (no worktrees: the tree has uncommitted work that worktrees would not contain, and the DB/node_modules are shared). Exclusive file ownership is the isolation mechanism.

| Agent | Owns (create/modify freely) |
|---|---|
| TL | root `package.json`, `package-lock.json`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `vitest.config.mts`, `backend/package.json`, `backend/package-lock.json`, `backend/tsconfig*.json`, `backend/jest.config.cjs`, `backend/test/jest-e2e.config.cjs`, `backend/src/common/contracts/**`, `engineering/*.md` (except the per-agent folders) |
| A01 Backend architect | `backend/src/{main.ts,app.module.ts,config/**,common/** (not contracts),prisma/**}`, `backend/src/modules/{health,audit}/**`, `backend/.env.example`, `backend/nest-cli.json`, `backend/eslint.config.mjs`, `backend/.prettierrc`, `backend/test/{setup,helpers}/**` (shared e2e app factory), `engineering/contracts/api-foundation.md` |
| A02 Database | `backend/prisma/**` (schema, migrations, seed), `backend/prisma.config.ts`, `backend/scripts/**`, `backend/test/db/**`, `engineering/contracts/database.md`, `engineering/DATABASE_DOCUMENTATION.md` |
| A03 Auth & users | `backend/src/modules/{auth,users,roles,mail}/**`, `backend/test/auth*.e2e-spec.ts`, `backend/test/users*.e2e-spec.ts`, `engineering/contracts/api-auth.md` |
| A04 Commerce | `backend/src/modules/{catalog,media,inventory,cart,wishlist,reviews,promotions}/**`, matching `backend/test/*.e2e-spec.ts`, `engineering/contracts/api-commerce.md` |
| A05 Orders & payments | `backend/src/modules/{checkout,orders,payments,shipping,tax}/**`, matching e2e specs, `engineering/contracts/api-orders.md`, `engineering/PAYMENTS.md` |
| A06 Admin | `src/app/admin/**`, `src/components/admin/**`, `src/lib/admin/**`, `backend/src/modules/{admin-dashboard,settings,content,communication}/**`, their e2e specs, `engineering/ADMIN_DASHBOARD_GUIDE.md`, `engineering/contracts/api-admin.md` |
| A07 Frontend perf | `src/app/layout.tsx`, `src/app/globals.css`, `src/app/(shop)/{layout,loading,page}.tsx`, `src/components/{home,layout,shared,ui,product,category,search,seo}/**`, `public/**`, `tests/perf*`, `engineering/PERFORMANCE_REPORT.md` |
| A08 Integration | `src/lib/api/**` (new), `src/services/**`, `src/stores/**`, `src/types/**`, `src/config/**`, `src/hooks/**`, `src/proxy.ts`, `src/app/api/**`, `src/components/{auth,account,cart,checkout,contact,wishlist,reviews}/**`, all `src/app/(shop)/**/page.tsx` not listed under A07, `engineering/FRONTEND_INTEGRATION_REPORT.md`, `engineering/contracts/frontend-adapter.md` |
| A09 QA | `tests/**` (except A07's perf tests), `e2e/**` (new Playwright suite at root), `backend/test/qa/**`, `qa-reports/fullstack/**`, `engineering/TEST_COVERAGE_REPORT.md` |
| A10 DevOps & security | `Dockerfile`, `backend/Dockerfile`, `docker-compose*.yml`, `.dockerignore`, `backend/.dockerignore`, `.github/**`, `deploy/**`, `.env.example` (root), `engineering/{SECURITY_REVIEW,CI_CD_DOCUMENTATION,DEPLOYMENT_GUIDE,LOCAL_SETUP_GUIDE,ENVIRONMENT_VARIABLES,BACKUP_AND_RECOVERY}.md` |
| A11 Deployment & CI/CD (from 2026-12-23) | `deploy/local-tunnel/**`, `engineering/DEPLOY_LOCAL_TUNNEL.md`, `engineering/status/agent-11.md`; deployment and CI/CD work in A10's files (`deploy/**`, `.github/**`, Dockerfiles, compose files, `.dockerignore`, `DEPLOYMENT_GUIDE.md`, `CI_CD_DOCUMENTATION.md`) now that A10's pass is done |

## Shared-edit protocol

1. Need a change in a file you do not own? Prefer a new file you own (e.g. a new component) and ask the owner for a one-line mount.
2. If the owner cannot act in time, a surgical `Edit` (never a whole-file rewrite) of at most ~10 lines is allowed for: registering a module in `app.module.ts`, mounting a component, adding an export. Append one line to `engineering/SHARED_EDITS.md`: `YYYY-MM-DD HH:MM | AGENT | file | what | why`.
3. Schema changes: append to `engineering/SCHEMA_REQUESTS.md`; only A02 edits `backend/prisma/**` and creates migrations.
4. New npm dependency: append to `engineering/DEPENDENCIES.md` under "Requests". The TL installs it. Do not run `npm install <pkg>` yourself.
5. Never revert or reformat another agent's file. Fix only type/lint errors in files you own; report others' errors in your status file.

## Isolation of runtime resources

| Agent | Postgres DBs (server `localhost:54329`, user/pass postgres/postgres) | API port | Next port | NEXT_DIST_DIR |
|---|---|---|---|---|
| A01 | `kb_a01` | 4101 | - | - |
| A02 | `kb_dev` (canonical, migrations), `kb_a02` | 4102 | - | - |
| A03 | `kb_a03` | 4103 | - | - |
| A04 | `kb_a04` | 4104 | - | - |
| A05 | `kb_a05` | 4105 | - | - |
| A06 | `kb_a06` | 4106 | 3206 | `.next-a06` |
| A07 | - | - | 3207 | `.next-a07` |
| A08 | `kb_a08` | 4108 | 3208 | `.next-a08` |
| A09 | `kb_a09`, `kb_test_*` | 4109 | 3209 | `.next-a09` |
| A10 | `kb_a10` | 4110 | 3210 | `.next-a10` |

Create a DB: `cd backend && node scripts/db-create.mjs kb_a05` then `DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a05 npx prisma migrate deploy`. The embedded Postgres server is started and owned by the TL; do not stop it. Stop only processes you started, by PID.

## Additions (TL, before launch)
- A06 also owns `e2e/admin/**` (admin Playwright specs). A09 owns `playwright.config.ts` and the rest of `e2e/**`.
- Colocated tests: Vitest now also runs `src/**/*.test.{ts,tsx}`; each agent may add tests next to the code it owns. Coverage: `npx vitest run --coverage` (@vitest/coverage-v8 installed).
- `src/app/robots.ts` and `src/app/sitemap.ts`: owned by A08; A06 may add the `/admin` disallow line via the shared-edit protocol.
- Backend global prefix `api/v1` must exclude `health`, `health/ready` and `media/*` (A01), so `/media/*` (A04 serves uploaded images) matches the Next rewrite.
- Cross-module service contracts (owners must export these names; consumers build against them):
  - A01 `AuditService.record({ actorId, action, entityType, entityId, metadata?, ip?, userAgent? })` (global `AuditModule`), `IdempotencyService` (`execute(key, scope, requestHash, handler)`), `common/money.ts`.
  - A03 `MailService.send({ to, template, data })` (outbox transport in dev/test), `AuthEventsService.onLogin(listener: ({ userId, req, res }) => Promise<void>)`.
  - A04 `InventoryService.decrementForOrder(tx, lines, ref)` / `restockForOrder(tx, lines, ref)` (throws `AppError` 409 `OUT_OF_STOCK` with `details.lines`), `CartService.getForRequest(req)`/`clear(cartId, tx?)`, `CouponService.evaluate(lines, code, userId?)`, `PricingService.effectiveUnitPrice(product, variant, at)`.
  - A05 `OrdersService` read helpers used by A06 dashboard may also be done with direct Prisma reads (read-only) in A06's own module.
- 2026-12-23: A02 finished. TL now owns `backend/prisma/**`, `backend/prisma.config.ts`, `backend/scripts/**`, `backend/test/db/**` and processes `engineering/SCHEMA_REQUESTS.md`.
