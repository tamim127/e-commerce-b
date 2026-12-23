# Architecture (Technical Lead, v1 2026-12-23)

## Shape

Modular monolith, three deployables, one database.

| Part | Path | Tech | Port (dev) |
|---|---|---|---|
| Storefront + admin UI | repo root (`src/`) | Next.js 16.5.1 App Router, React 19, Tailwind 4 (existing, design preserved) | 3000 is a stray `next dev` that is NOT ours: never stop it. Use the per-agent ports below |
| API | `backend/` | NestJS 11.2, TypeScript strict, Express, class-validator, Swagger | 4000 default |
| Database | PostgreSQL 17 | Prisma 7.10 (driver adapter `@prisma/adapter-pg`, client generated to `backend/src/generated/prisma`, CJS) | 54329 (embedded dev server) / 5432 (Docker) |

Admin dashboard = `src/app/admin/**` inside the same Next app (shares brand, fonts, UI kit, same-origin cookie). It has its own layout (no shop header/footer).

## Request flow

Browser -> Next (same origin) -> rewrite `/api/v1/*` and `/media/*` -> `API_INTERNAL_URL` (Nest). Server components call `API_INTERNAL_URL` directly and forward the `kb_session` cookie when the call is user-specific. CSP stays `connect-src 'self'`.

## Backend layout (`backend/src`)

```
main.ts                      bootstrap: helmet, cookie-parser, CORS(WEB_ORIGIN), global prefix api/v1, pipes, filter, swagger, shutdown hooks  (A01)
app.module.ts                imports every module (A01 owns; others add ONE import line each and log it in SHARED_EDITS.md)
config/                      env schema + typed config (A01)
common/contracts/            AppError, auth decorators, Page<T> (TL; frozen API, additive changes via TL)
common/                      filters, interceptors, pipes, request-id, money helpers, pagination helpers (A01)
prisma/                      PrismaModule (global) + PrismaService (A01)
generated/prisma/            Prisma client output (generated, git-ignored)
modules/health               /health, /health/ready (A01)
modules/audit                AuditModule (global) AuditService.record() (A01)
modules/auth, users, roles, mail   (A03)
modules/catalog (products, categories, brands, attributes), media, inventory, cart, wishlist, reviews, promotions (coupons, campaigns, flash sales)  (A04)
modules/checkout, orders, payments, shipping, tax  (A05)
modules/admin-dashboard, settings, content, communication (contact, newsletter)  (A06 backend part)
```

Every module: `*.module.ts`, `*.controller.ts` (public) and/or `admin-*.controller.ts` (`/admin/...`, permission-guarded), `*.service.ts`, `dto/*.dto.ts`, `*.spec.ts` unit tests next to code, e2e tests in `backend/test/<module>.e2e-spec.ts`.

## Cross-cutting rules

- Auth default is DENY: the global guard (A03) requires a session unless the handler has `@Public()` or `@OptionalAuth()`. Admin handlers use `@RequirePermissions(...)`. Import from `@/common/contracts`.
- Expected failures throw `AppError(status, CODE, banglaMessage, { fieldErrors })`. Never return 200 with an error inside.
- All money math in integer paisa (`common/money.ts`, A01); DB columns `Decimal(12,2)`; API JSON numbers in Taka (max 2 decimals).
- Every state change by staff calls `AuditService.record({ actorId, action, entityType, entityId, metadata })`.
- Logs: pino JSON with `requestId`; never log passwords, tokens, cookies, full card/phone/email (redact paths configured by A01).
- Writes that create money movement (orders, payments) accept `Idempotency-Key`.
- No real emails, no real payments: `MAIL_TRANSPORT=outbox` (DB/file capture) and payment provider `sandbox` in dev/test.

## Frontend rules

- The approved storefront design is frozen. Integration changes data sources, not markup/styling.
- `NEXT_PUBLIC_APP_MODE=demo` keeps the existing self-contained demo (the 95 Vitest tests and the QA harness depend on it). `production` talks to the API through `src/lib/api/` (A08). No silent demo fallbacks in production.
- Builds by agents use `NEXT_DIST_DIR=.next-aNN` and delete that folder afterwards.
