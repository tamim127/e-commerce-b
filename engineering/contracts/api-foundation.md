# API foundation (Agent 01)

Conventions every backend module follows. Route surface and business contracts: `engineering/API_CONTRACTS.md`. Live schema: `GET /api/docs` (UI), `GET /api/docs-json`.

## 1. Request pipeline (`src/app.setup.ts` `configureApp(app)`, shared by `main.ts` and the e2e helper)

| Order | Piece | Notes |
|---|---|---|
| 1 | `requestIdMiddleware` | Accepts `X-Request-Id` when it matches `^[A-Za-z0-9._:-]{1,128}$`, else generates a UUID. Sets `req.id` and the `X-Request-Id` response header |
| 2 | `helmet()` | Default helmet headers (CSP, nosniff, frame-options, HSTS, ...). `x-powered-by` disabled |
| 3 | `cookie-parser` | `req.cookies.kb_session`, `req.cookies.kb_cart` |
| 4 | CORS | `origin = WEB_ORIGIN` (list), `credentials: true`, allowed headers `Content-Type, Accept, Idempotency-Key, X-Order-Token, X-Request-Id, X-Requested-With`, exposed `X-Request-Id, Retry-After` |
| 5 | pino-http (nestjs-pino) | JSON logs, `requestId` on every line, health probes not auto-logged |
| 6 | Guards | `ClientIpThrottlerGuard` (A01, global; section 8) + `AuthGuard` (A03, global default-deny) |
| 7 | `ValidationPipe` | `whitelist`, `forbidNonWhitelisted`, `transform`. Implicit conversion is OFF |
| 8 | `AllExceptionsFilter` | One error shape for everything (section 3) |

Global prefix `api/v1`, excluded: `GET /health`, `GET /health/ready`, `ALL /media/{*path}`. Raw body is enabled (`rawBody: true`): webhook handlers read `req.rawBody` (Buffer) for signature checks.

HTTP server timeouts (FS-003, `applyServerTimeouts` in `configureApp`): `server.keepAliveTimeout = HTTP_KEEP_ALIVE_TIMEOUT_MS` (default 65000) and `server.headersTimeout = HTTP_HEADERS_TIMEOUT_MS` (default 66000; must be greater, boot fails otherwise). The keep-alive timeout must be LONGER than the idle-socket timeout of every proxy in front (Next rewrite proxy, load balancer, commonly 60 s); with Node's 5 s default the API closed sockets the proxy was reusing and the proxy answered 500 (ECONNRESET). Proven by `test/server-timeouts.e2e-spec.ts` (same socket reused after 6 s idle).

## 2. Configuration (`src/config/`)

- Core keys (`CoreEnv` in `app.config.ts`) are validated on boot; a bad or missing key stops the process with a list of every problem (`EnvValidationError`). Typed access: `@Inject(appConfig.KEY) cfg: AppConfig`.
- `AppConfig`: `nodeEnv, isProduction, isTest, port, databaseUrl, webOrigins[], appUrl, cookieSecure, logLevel, logPretty, mailTransport, trustProxy, swaggerEnabled, redisUrl?, throttle { enabled, global {limit, ttlMs}, auth {limit, ttlMs}, keyPrefix } }` (`rateLimit` is a deprecated alias).
- Module keys: `defineModuleConfig(namespace, EnvClass, map)` + `ConfigModule.forFeature(x)` in the module (example in `src/config/define-module-config.ts`). Env helpers: `@EnvBoolean()`, `@EnvInt()`, `@EnvList()`. Empty env strings count as "not set".
- Every key is listed in `backend/.env.example`. Module keys are read by the owning module's own config (A03 `auth.config.ts`, A04 `commerce.config.ts`, A05 `orders.config.ts`), not by `AppConfig`.

### Operational scripts

| Task | Command (in `backend/`) |
|---|---|
| Create an admin account (reads `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`) | `npx tsx src/modules/users/cli/create-admin.ts` |
| Export OpenAPI | `npx ts-node --transpile-only -r tsconfig-paths/register tools/export-openapi.ts openapi.json` |
| Boot check (all modules + optional unregistered ones) | `DATABASE_URL=... npx ts-node --transpile-only -r tsconfig-paths/register tools/boot-check.ts [dir/file.module:ClassName,...]` |
| Reference seed / dev seed | `npm run db:seed` / `npm run db:seed:dev` (needs `SEED_DEV_PASSWORD`, `SEED_STAFF_PASSWORD`) |

Scripts that boot Nest (DI) must run under ts-node or the built `dist/`, not tsx: esbuild does not emit decorator metadata.

## 3. Errors

Body: `{ code, message, fieldErrors?, details?, requestId }`. `message` is user-safe Bengali. `requestId` equals the `X-Request-Id` header.

Throw `new AppError(status, CODE, banglaMessage, { fieldErrors?, details? })` from `@/common/contracts` for every expected failure. Plain Nest `HttpException`s are allowed but their English message is replaced by the default Bengali message for the status.

Mapping in the filter:

| Thrown | Status | code |
|---|---|---|
| `AppError` | its status | its code (+ fieldErrors, details) |
| ValidationPipe failure | 400 | `VALIDATION_FAILED`, `fieldErrors` keyed by DTO path (`address.phone`, `items.0.quantity`) |
| Malformed JSON body | 400 | `BAD_REQUEST` |
| Body too large | 413 | `PAYLOAD_TOO_LARGE` |
| `HttpException` 400/401/403/404/405/409/413/415/422/429/503 | same | `BAD_REQUEST`/`UNAUTHENTICATED`/`FORBIDDEN`/`NOT_FOUND`/`METHOD_NOT_ALLOWED`/`CONFLICT`/`PAYLOAD_TOO_LARGE`/`UNSUPPORTED_MEDIA_TYPE`/`UNPROCESSABLE`/`RATE_LIMITED`/`SERVICE_UNAVAILABLE` |
| Unknown route | 404 | `NOT_FOUND` |
| Prisma `P2002` (unique) / `P2003` (FK) | 409 | `CONFLICT` |
| Prisma `P2025` (record not found) | 404 | `NOT_FOUND` |
| Anything else | 500 | `INTERNAL` (logged with stack; nothing internal in the body) |

Validation messages: class-validator's English defaults are replaced with Bengali fallbacks; a constraint `message` containing Bengali is used as is (`@IsNotEmpty({ message: "নাম লিখুন" })`).

### Error code catalogue

| Code | Status | Owner / meaning |
|---|---|---|
| `VALIDATION_FAILED` | 400 | A01 pipe; also `parseSort` |
| `BAD_REQUEST` | 400 | A01 generic |
| `IDEMPOTENCY_KEY_REQUIRED` | 400 | A01 `requireIdempotencyKey` |
| `UNAUTHENTICATED` | 401 | A03 guard |
| `FORBIDDEN` | 403 | A03 guard / permission check / Origin check |
| `NOT_FOUND` | 404 | any |
| `CONFLICT` | 409 | generic / Prisma unique |
| `EMAIL_TAKEN` | 409 | A03 |
| `IDEMPOTENCY_CONFLICT` | 409 | A01 same key, different body |
| `IDEMPOTENCY_IN_PROGRESS` | 409 | A01 same key while the first request is still running |
| `OUT_OF_STOCK` | 409 | A04 (`details.lines`) |
| `PAYLOAD_TOO_LARGE` | 413 | A01 / A04 media |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | A04 media |
| `PRICE_CHANGED` | 422 | A05 |
| `COUPON_INVALID` | 422 | A04 |
| `UNPROCESSABLE` | 422 | generic |
| `RATE_LIMITED` | 429 | A01 throttler (+ `Retry-After` seconds) |
| `INTERNAL` | 500 | A01 filter |
| `NOT_READY` / `SERVICE_UNAVAILABLE` | 503 | A01 `/health/ready` (`details.checks`) / generic |

Modules may add codes (UPPER_SNAKE English); list them in your module contract doc.

## 4. Lists and pagination (`src/common/pagination.ts`)

```ts
class AdminOrderQuery extends PageQueryDto { @IsOptional() @IsEnum(OrderStatus) status?: OrderStatus }
const sort = parseSort(q.sort, { createdAt: "createdAt", total: "grandTotal" }, { field: "createdAt", direction: "desc" });
const [items, total] = await prisma.$transaction([
  prisma.order.findMany({ where, orderBy: toOrderBy(sort), ...skipTake(q) }),
  prisma.order.count({ where }),
]);
return toPage(items.map(toDto), total, q);
```

`page >= 1` (default 1), `pageSize 1..100` (default 20), `sort` = `field` | `-field`, only whitelisted names (others: 400 `VALIDATION_FAILED`, `fieldErrors.sort`). Query conversions: `@Type(() => Number)`, or `ToBoolean()`, `ToNumber()`, `Trim()`, `ToStringArray()` from `src/common/transforms.ts`.

## 5. Money (`src/common/money.ts`)

DB `Decimal(12,2)` -> `toPaisa(decimal)` -> integer math -> `toTaka(paisa)` for JSON / `toDecimalString(paisa)` for writes. Helpers: `addPaisa`, `subtractPaisa`, `multiplyPaisa(unit, qty)`, `percentOf(amount, percent)` (**half-up, away from zero**, percent up to 4 decimals, BigInt internally), `clampPaisa`, `minPaisa`, `maxPaisa`, `allocatePaisa(total, weights)` (largest remainder, parts always sum to total), `takaJson(decimal)`. Inputs with more than 2 decimals throw `MoneyError` (a programming error -> 500).

## 6. Idempotency (`src/common/idempotency.service.ts`, global)

```ts
const key = requireIdempotencyKey(req);                      // 400 IDEMPOTENCY_KEY_REQUIRED if missing/invalid (8-128 chars [A-Za-z0-9_-])
return this.idempotency.execute(key, "POST /orders", hashRequest(dto), () => this.createOrder(dto, user), { userId: user?.id });
```

Same key + same hash: stored JSON replayed (handler not run). Different hash: 409 `IDEMPOTENCY_CONFLICT`. Concurrent duplicate: exactly one runs, others 409 `IDEMPOTENCY_IN_PROGRESS` (unique `(scope, key)`). Handler throws: claim released, retry allowed. Keys expire after 24 h; an IN_PROGRESS claim older than 60 s is treated as abandoned. Return JSON-serialisable DTOs (Dates replay as ISO strings). `purgeExpired()` for cleanup jobs.

## 7. Audit (`src/modules/audit`, global)

`auditService.record({ actorId, action, entityType, entityId?, metadata?, ip?, userAgent?, requestId? }, tx?)`. Use `...auditContext(req)` for ip/userAgent/requestId and pass the Prisma `tx` so the audit row commits with the change. Secret-looking metadata keys are redacted. Action names: `<entity>.<verb>` (`product.update`, `order.status_change`, `role.permissions_change`).

## 8. Rate limiting

Global `ClientIpThrottlerGuard` (ThrottlerGuard keyed on `clientIp(req)` from `src/common/client-ip.ts`), per IP: `THROTTLE_GLOBAL_LIMIT` per `THROTTLE_GLOBAL_TTL_MS` (120/60 s). Per route: `@Throttle({ default: { limit, ttl } })`, `@SkipThrottle()`, or `@AuthThrottle()` (`src/common/throttle.ts`, `THROTTLE_AUTH_LIMIT`/`THROTTLE_AUTH_TTL_MS`, 5/60 s). 429 -> `RATE_LIMITED` + `Retry-After`. Client IP (FS-101, D14): only `req.ip` + `TRUST_PROXY`, never raw X-Forwarded-For. Production (TLS proxy -> Next -> API): `TRUST_PROXY=1` (right-most XFF entry); `true` refused in production; bad IP/CIDR lists refused at boot; with `false` a one-time warning is logged when XFF arrives. Use `clientIp(req)` for any per-IP key. Internal caller (D15, `src/common/internal-caller.ts`): GET/HEAD on @Public catalogue routes with a valid `X-Internal-Caller` (= `INTERNAL_API_SECRET`, constant-time) and NO X-Forwarded-For count in bucket `internal-caller` (`THROTTLE_INTERNAL_LIMIT`, default 3000 per window per route); otherwise ignored. Header is log-redacted, not CORS-allowed. Note: guards do not run for unmatched routes, so a 404 for an unknown path is never throttled.

Storage (`ResilientThrottlerStorage`): Redis when `REDIS_URL` is set (counters shared by every API instance, keys prefixed with `THROTTLE_KEY_PREFIX`); in-memory otherwise. If Redis fails mid-request, that request is counted in memory (fail-soft, per instance) and `/health/ready` turns 503 so alerting notices.

## 8a. Redis (`src/common/redis`, global, D11)

```ts
constructor(private readonly redis: RedisService) {}
if (this.redis.client) {                       // null when REDIS_URL is not set (dev/test only)
  const n = await this.redis.client.incr(key); // key: "<module>:<purpose>:<id>", e.g. "orders:track:<ip>"
  if (n === 1) await this.redis.client.pexpire(key, ttlMs);
} else { /* in-memory fallback */ }
```

- `REDIS_URL` required in production (boot fails without it), optional elsewhere (warning at boot).
- One shared ioredis client: lazy connect in the background at boot (never blocks startup), reconnect backoff 100 ms * n capped at 5 s (never gives up), `commandTimeout` 1 s, `maxRetriesPerRequest` 1, QUIT on shutdown. Do not create your own connections; do not call `quit()` on the shared client.
- Commands can fail while Redis is down: catch and decide deliberately (fail open for counters, fail closed for security decisions).
- Always set a TTL; prefix keys with your module name.
- Tests: `createTestApp({ env: { REDIS_URL: "redis://127.0.0.1:6379/15" } })`; only ever FLUSHDB database 15 (`test/foundation-redis.e2e-spec.ts`). `createTestApp` gives each app a random `THROTTLE_KEY_PREFIX` so suites sharing one Redis (CI) do not see each other's rate-limit counters; your own keys need unique names per test.

## 9. Logging

pino JSON, level `LOG_LEVEL`. Request lines carry `requestId`, method, URL (sensitive query values like `token=` masked), status, duration. Headers and bodies are not logged; redaction paths (`REDACT_PATHS` in `src/common/logger.config.ts`) cover authorization, cookie, set-cookie, idempotency-key, password, token, secret fields. Inject `PinoLogger` or use Nest `Logger`; never log PII in full.

## 10. Health

`GET /health` -> `{ status: "ok", uptimeSeconds }` (liveness, no dependencies). `GET /health/ready` -> `{ status: "ok", checks: { database: { status: "up", latencyMs }, redis: { status: "up", latencyMs } | { status: "disabled" } } }`, or 503 `NOT_READY` with `details.checks` when the database or a configured Redis is unreachable (no error text exposed). Both public and not throttled.

## 11. Adding a module

1. `src/modules/<name>/<name>.module.ts`, controllers (`admin-*.controller.ts` for `/admin/...`), `*.service.ts`, `dto/*.dto.ts`, `*.spec.ts` next to the code, `test/<name>.e2e-spec.ts`.
2. Register: one import line + one entry in the `features` array of `src/app.module.ts`; log it in `engineering/SHARED_EDITS.md`.
3. Auth: default deny; mark public routes `@Public()` / `@OptionalAuth()`, admin routes `@RequirePermissions(...)`.
4. Swagger: `@ApiTags("<name>")`; the nest-cli swagger plugin documents DTOs at build time.
5. Env keys: `defineModuleConfig` + add to `backend/.env.example`.

## 12. Testing

```ts
import { createTestApp, truncateAll, type TestApp } from "./helpers";
let t: TestApp;
beforeAll(async () => { t = await createTestApp(); await truncateAll(t.prisma, { except: ["roles", "permissions", "role_permissions"] }); });
afterAll(() => t.close());
it("...", () => t.agent().post("/api/v1/auth/login").send({...}).expect(200));   // agent keeps cookies, sends Origin
```

`truncateAll` re-seeds the system roles, permissions and grants (`ROLES`/`PERMISSIONS` from `prisma/seed.ts`, idempotent) after truncating, so suites are order-independent (FS-002); pass `{ reseedRoles: false }` for truly empty role tables. Shipping/tax/settings are not re-seeded: call `seedReference()` if needed.

Options: `env` (e.g. `{ THROTTLE_GLOBAL_LIMIT: "10000" }`), `override` (provider overrides), `imports` (test-only modules). Test defaults: `NODE_ENV=test`, `LOG_LEVEL=silent`, `COOKIE_SECURE=false`, `WEB_ORIGIN=APP_URL=http://localhost:3000`, `MAIL_TRANSPORT=outbox`. `truncateAll` refuses databases not named `kb_aNN`, `kb_test` or `kb_test_*`.

Run: `cd backend && DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN npm run test:e2e -- test/<file>`; unit: `npx jest <path>`.
