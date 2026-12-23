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

(Filled in at the end of the run, after the other agents delivered. See below.)
