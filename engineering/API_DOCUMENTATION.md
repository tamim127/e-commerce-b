# API documentation (KroyBela backend)

The NestJS API lives in `backend/`. Base path `/api/v1` (plus `/health`, `/health/ready`, `/media/*` without prefix). In the browser it is reached through the Next.js rewrite on the same origin (`/api/v1/*` -> `API_INTERNAL_URL`).

## OpenAPI

| What | Where |
|---|---|
| Swagger UI | `http://localhost:4000/api/docs` (enabled by default outside production; `SWAGGER_ENABLED`) |
| OpenAPI JSON | `http://localhost:4000/api/docs-json` |
| Auth scheme | cookie `kb_session` (log in via `POST /api/v1/auth/login` in the same browser, then "Try it out" sends the cookie) |

### Export `openapi.json` (no server, no DB connection)

```bash
cd backend
npx ts-node --transpile-only -r tsconfig-paths/register tools/export-openapi.ts openapi.json
```

The script builds the Nest module graph without `init()` and writes the document. Under ts-node the nest-cli Swagger plugin does not run, so DTO property schemas come only from explicit `@ApiProperty` decorators; for the fullest schema, export from a built server: `npm run build && npm start` then `curl http://localhost:4000/api/docs-json > openapi.json`.

## Conventions

`engineering/contracts/api-foundation.md`: request pipeline, error shape and code catalogue, pagination, money, idempotency, audit, rate limits, logging, health, how to add a module, testing helpers.
`engineering/API_CONTRACTS.md`: route surface, permission catalogue, order/payment state machines.

## Per-module contract docs

| Area | Owner | Doc |
|---|---|---|
| Foundation, health, audit | A01 | `engineering/contracts/api-foundation.md` |
| Database schema | A02 | `engineering/contracts/database.md`, `engineering/DATABASE_DOCUMENTATION.md` |
| Auth, users, roles, mail | A03 | `engineering/contracts/api-auth.md` |
| Catalogue, media, inventory, cart, wishlist, reviews, promotions | A04 | `engineering/contracts/api-commerce.md` |
| Checkout, orders, payments, shipping, tax | A05 | `engineering/contracts/api-orders.md`, `engineering/PAYMENTS.md` |
| Admin dashboard, settings, content, communication | A06 | `engineering/contracts/api-admin.md`, `engineering/ADMIN_DASHBOARD_GUIDE.md` |
| Frontend adapter | A08 | `engineering/contracts/frontend-adapter.md` |

(A doc listed here may still be in progress; check the owner's `engineering/status/agent-NN.md`.)

## Quick reference

- Errors: `{ code, message, fieldErrors?, details?, requestId }`, Bengali `message`.
- Lists: `{ items, total, page, pageSize }`, `?page=&pageSize=&sort=field|-field`.
- Money: Taka JSON numbers (2 decimals). IDs: UUID. Dates: ISO 8601 UTC.
- Money-moving POSTs require `Idempotency-Key`.
- Every response carries `X-Request-Id`.
