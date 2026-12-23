# Security review (Agent 10)

Defensive, read-only review of the design and of other agents' code. Agent 10 does not edit other agents' files:
findings name the owner agent; new defects are also appended to `engineering/DEFECTS.md` (FS-xxx).

Severity: **Critical** (exploitable now, data/money at risk) / **High** (must fix before public launch) /
**Medium** (fix before or soon after launch) / **Low** (hardening) / **Info**.

---

## Pass 1: design review (2026-12-23, early in the run)

Inputs: `engineering/ARCHITECTURE.md`, `API_CONTRACTS.md`, `DATABASE_CONTRACTS.md`, `DECISION_LOG.md`,
`next.config.ts`, and the first backend code (`app.setup.ts`, `app.module.ts`, `config/app.config.ts`,
`common/logger.config.ts`, `modules/auth/{auth.guard,cookie.util,origin.util,crypto.util,rate-limiter}.ts`,
`modules/payments/domain/webhook-signature.ts`, `src/lib/api/revalidate.ts`).

### Design decisions that are sound

| Area | Assessment |
|---|---|
| Sessions | Opaque 256-bit random token (`randomBytes(32)`), stored as SHA-256 only, httpOnly + SameSite=Lax + Secure (default on in production), sliding 30 d / absolute 90 d, revocable session list (D4). No token reachable from JS. |
| Auth default | Global guard is deny-by-default; `@Public()` / `@OptionalAuth()` opt out; `@RequirePermissions` needs every listed permission (`decideAccess`, pure and unit-testable). |
| CSRF | SameSite=Lax cookie plus an Origin/Referer allow-list check on every unsafe method (public routes included); cookie-bearing requests without Origin/Referer are refused; `Origin: null` never matches. This is the OWASP "verify origin with standard headers" defence and is adequate without tokens because no state change is reachable by GET. |
| Same-origin proxy | Browser talks only to the Next origin (`/api/v1/*`, `/media/*` rewrites), so the cookie is first-party and CSP `connect-src 'self'` holds (D3). |
| Passwords | argon2id (`@node-rs/argon2`). |
| Webhooks | HMAC-SHA256 over `timestamp.rawBody`, 300 s tolerance, constant-time compare; payment status changes only from verified server-side events (contract). `rawBody: true` is enabled in `main.ts`. |
| Validation | Global `ValidationPipe` with whitelist + forbidNonWhitelisted + transform; env validated at boot (fails fast, lists every problem). |
| Errors | `{ code, message, requestId }` only; Bengali user-safe messages; no stack traces in responses (AllExceptionsFilter). |
| Logging | pino JSON, request id, request bodies never logged, redaction of auth/cookie/set-cookie/idempotency headers and password/token/secret keys, sensitive query parameters masked, health probes not logged. |
| Money | Integer paisa in code, `Decimal(12,2)` in DB (no float rounding exploits). |
| Revalidation hook | Next `/api/revalidate` uses a shared secret with constant-time compare and a tag allow-list. |
| Secrets | `.env*` git-ignored at root and in backend; only `.env.example` files committed; Docker build contexts exclude every `.env*`. |
| DB access | Least-privilege role model provided by A10: `deploy/db-roles.sql` (migrator owns schema; runtime `kb_app` DML only; `kb_backup` read-only). Verified on a throwaway database (see BACKUP_AND_RECOVERY.md). |

### Design risks raised in pass 1 (tracked to pass 2)

| ID | Sev | Finding | Owner |
|---|---|---|---|
| D-1 | High | **Rate limiting keys on `req.ip`, but every API request arrives from the Next server** (browser -> Next rewrite -> API, and server components -> API). With `TRUST_PROXY=false` (default) the global 120/min/IP throttle and the 5/min auth limiter become one shared bucket for the whole site: a single busy minute (or one attacker) throttles every customer, and per-IP limits stop meaning anything. Next's rewrite proxy forwards an incoming `X-Forwarded-For` unchanged and does not append its own hop. Required: TLS proxy in front of Next appends XFF; API `TRUST_PROXY=1` in that topology (DEPLOYMENT_GUIDE documents it); server-side API calls from Next forward the client's `x-forwarded-for` (A08 `src/lib/api/client.ts` forwards only the cookie today) or are exempted/limited separately. | A01 (throttler tracker), A08 (forward XFF), A10 (topology docs) |
| D-2 | Medium | Auth limiter and throttler are in-memory per process; limits multiply with replicas. Acceptable for one instance; Redis store needed before horizontal scaling (A03 documents it). | A03/A01 |
| D-3 | Medium | CSP keeps `'unsafe-inline'` for scripts (Next bootstrap). A nonce-based CSP needs dynamic rendering; accepted for now, revisit with A07. | A07/TL |
| D-4 | Medium | HSTS is not sent by the app (by design). Must be set at the TLS proxy/CDN: `Strict-Transport-Security: max-age=31536000; includeSubDomains` (preload only after the domain is final). `deploy/healthcheck.sh` warns when absent. | A10 (deployment) |
| D-5 | Low | `helmet()` defaults on the API include a CSP for JSON responses and Swagger; Swagger UI must stay disabled in production (`SWAGGER_ENABLED` defaults to off when `NODE_ENV=production`; verify in pass 2). | A01 |
| D-6 | Info | `next.config.ts` `rewrites()` is evaluated at build time: `API_INTERNAL_URL` must be supplied as a build argument (Dockerfile does). | A10 |

---

## Pass 2: implementation review

Date: 2026-12-23 (end of run). Method: code reading of the delivered backend (`app.setup.ts`, `common/client-ip.ts`,
`modules/auth/*`, `modules/media/*`, `modules/payments/**`, `modules/orders/*`, admin CSV export), `next.config.ts`,
`src/lib/api/client.ts`, Dockerfiles/compose/workflows; runtime checks only where stated. Read-only for other agents' code.

### Findings

| ID | Sev | Finding | Owner | Status |
|---|---|---|---|---|
| FS-101 (D-1) | High | Client IP lost behind the Next proxy: rewrites add no `X-Forwarded-For`, SSR calls forward only the cookie, so with `TRUST_PROXY=false` all per-IP limits (global 120/min, auth 5/min, contact, track-order) are one site-wide bucket (lockout/DoS by one client). | A01 + A08, A10 docs | OPEN. A01 added `common/client-ip.ts` + production boot warning (D14); A08 forwarding in progress. Runtime check with two clients still needed. |
| D-2 | Medium | Rate-limit store: now Redis (`REDIS_URL`, D11) and **required when `NODE_ENV=production`** (env validation). Resolved for multi-instance. | A01 | Resolved |
| D-3 | Medium | CSP keeps `'unsafe-inline'` for scripts (Next bootstrap). | A07/TL | Accepted, revisit |
| D-4 | Medium | HSTS only at the TLS proxy (documented in DEPLOYMENT_GUIDE; `deploy/healthcheck.sh` warns). | A10 | Documented |
| D-5 | Low | Swagger: `SWAGGER_ENABLED` defaults to off when `NODE_ENV=production`. Local compose sets it `true` for evaluation only; production compose leaves it unset. | A01 | Verified (code) |
| FS-103 | Low | API runtime image contained the `prisma` CLI (peer dep of `@prisma/client`): 4 high npm advisories, not reachable at runtime. | A10 | FIXED: `--omit=peer` in `backend/Dockerfile` prod-deps stage (verification in status/agent-10.md) |
| FS-102 | Low | `NEXT_DIST_DIR` builds append `.next-*` includes to `tsconfig.json`. | TL | OPEN (hygiene) |
| P2-1 | Info | CSP `form-action 'self'` blocks an HTML form POST from the storefront to SSLCommerz; the checkout must redirect (GET) to `GatewayPageURL`. | A05/A08 | Note for integration |
| P2-2 | Info | Registration answers `EMAIL_TAKEN` by contract (account enumeration), mitigated by the auth rate limit (which depends on FS-101). | A03/TL | Accepted by contract |
| P2-3 | Info | No backend error-monitoring integration (structured logs only). | TL | Open decision |
| P2-4 | Low | `deploy.yml` interpolates `vars.*` (admin-set environment variables) directly into `run:` shell lines. Not attacker-controlled (inputs are a choice list or used only as checkout `ref`), but passing them via `env:` would be more robust. | A10 | Hardening, not changed (no push rights; owner decides) |

### FS-101 follow-up: D14 topology and D15 internal caller (2026-12-23)

- D14 confirmed for production: the TLS proxy appends the client address to `X-Forwarded-For`, Next passes it through,
  API `TRUST_PROXY=1` (trust exactly the web hop) so `req.ip` is the right-most entry written by the proxy; client-sent
  XFF values stay to the left and are ignored. `web` must never be reachable directly. Documented in DEPLOYMENT_GUIDE
  "Client IP and rate limits"; `deploy/docker-compose.prod.yml` comments name `TRUST_PROXY=1` in `api.env`.
- D15 (`backend/src/common/internal-caller.ts`, A01): `X-Internal-Caller: <INTERNAL_API_SECRET>` is honoured only when
  the secret is configured (32-256 chars, constant-time compare), the request has **no** `X-Forwarded-For` (header
  ignored otherwise, so a browser request via the rewrite cannot use it), the method is GET/HEAD, the handler is
  `@Public` and the route is in the catalogue allow-list. It moves the request to a separate bucket with a **raised
  limit** (`THROTTLE_INTERNAL_LIMIT`, default 3000/window/route), **not an exemption**: a leaked secret still has a ceiling
  and never reaches auth, cart, checkout, orders or payment actions. The header is redacted in logs
  (`logger.config.ts`) and not in CORS `allowedHeaders`. Secret handling: same value in `api.env` and `web.env`,
  runtime only on web (never `NEXT_PUBLIC_*`/build arg), empty in every `.env.example` and compose default.
  Assessment: sound. Residual: A08 must strip any caller-supplied `x-internal-caller` and send it only from server code.

### Today's payment change (2026-12-23)

- The dev-only **sandbox payment page** (`GET /payments/sandbox/:paymentId`, `payments.controller.ts`) now sends
  `Referrer-Policy: strict-origin` (was `no-referrer`). With `no-referrer`, browsers send `Origin: null` on the page's
  form POST, which the CSRF origin check correctly rejects, so the sandbox buttons never worked. `strict-origin` sends
  only the origin (never the path/query that carries the sandbox token) and nothing on HTTPS->HTTP. The CSRF check is
  unchanged: `Origin: null` still never matches. Assessment: correct fix, no weakening.
- The sandbox provider stays **refused when `NODE_ENV=production`** (`sandbox.provider.ts`: `DISABLED_IN_PRODUCTION`,
  checked before `PAYMENT_SANDBOX_ENABLED`). Note: the local `docker-compose.yml` API runs with `NODE_ENV=production`, so the
  sandbox is unavailable there by design; use the host dev setup (`npm run start:dev`) to try it.
- SSLCommerz (A05): a payment becomes PAID only after server-side validation (`validationserverAPI.php` with `val_id`);
  the IPN body is never trusted (`verify_sign` checked when present, then re-confirmed by validation or transaction
  query); amount mismatch is refused (`AMOUNT_MISMATCH`). Live mode needs `SSLCOMMERZ_SANDBOX=false` **and**
  `SSLCOMMERZ_ALLOW_LIVE=true`. The only Origin-check exemption is `CrossSiteCallback` on the return route (TL decision below).

### Verified OK in pass 2 (code)

Deny-by-default global guard; Origin/Referer check on unsafe methods; session rotation on login (fixation);
constant-time compares (sessions, webhooks, revalidate secret); uniform login errors; media path-traversal guard plus
`nosniff` and sandboxed CSP on served files; CSV formula-injection escaping in admin exports; sandbox page HTML escaping
and production gating; no raw unsafe SQL (`$queryRawUnsafe`/`$executeRawUnsafe` not used); Swagger off in production by
default; `REDIS_URL` required in production; containers run as non-root with no migrate on boot; runtime image without
dev tooling or the Prisma CLI; `.env*` excluded from Docker build contexts.

### Open before public launch

FS-101 (runtime-verified fix), HSTS at the proxy, live SSLCommerz host list and IPN reachability review at go-live,
`COOKIE_SECURE` unset/true behind TLS, secrets only in the host env files.

## Decision: CrossSiteCallback (2026-12-23, TL)
- One route only: `POST /payments/sslcommerz/return/:outcome`, required by SSLCommerz's cross-site form POST. Origin check skipped for that route only; no cookie auth; body ignored except `tran_id`/`val_id`; payment confirmed only by server-side validation. Review at go-live: confirm the live host list and that IPN is validated server-side.
