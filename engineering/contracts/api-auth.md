# API: authentication, users, roles, mail (Agent 03)

Code: `backend/src/modules/{auth,users,roles,mail}`. Tests: unit `src/modules/**/**.spec.ts`, e2e `backend/test/auth.e2e-spec.ts`, `backend/test/users.e2e-spec.ts`.
All paths below are under `/api/v1`. Errors use the global shape `{ code, message, fieldErrors?, details?, requestId }`.

## 1. Session and cookie model

- Opaque token: 32 random bytes, base64url, in cookie `kb_session` (`HttpOnly; SameSite=Lax; Path=/`; `Secure` when `COOKIE_SECURE=true`, which defaults to true when `NODE_ENV=production`; optional `COOKIE_DOMAIN`). Cookie Max-Age = absolute lifetime.
- DB (`sessions`) stores only `SHA-256(token)` (hex). The raw token exists only in the Set-Cookie header.
- Expiry: sliding `expiresAt` = last use + 30 days (`SESSION_IDLE_DAYS`), capped by `absoluteExpiresAt` = creation + 90 days (`SESSION_ABSOLUTE_DAYS`). `lastSeenAt`/`expiresAt` are written at most once per minute per session.
- A session resolves only when not revoked, not expired, and the user is `ACTIVE` and not soft-deleted. Suspended/disabled users therefore get 401 immediately, and suspension also revokes every session.
- Login/register revoke any session cookie presented with the request (session fixation) and issue a fresh one.

## 2. Global guard (default deny) and how other modules use it

`AuthModule` registers `AuthGuard` as `APP_GUARD`. Import the decorators from `@/common/contracts`:

| Decorator | Meaning |
|---|---|
| (none) | Session required, else 401 `UNAUTHENTICATED` |
| `@Public()` | No session needed; the session store is not even read (`request.user` stays undefined) |
| `@OptionalAuth()` | Guests and users; `request.user` set when a valid session exists |
| `@RequirePermissions("orders:read", ...)` | Session + every listed permission, else 403 `FORBIDDEN`. `"*"` grants all; `resource:*` also matches |
| `@CurrentUser()` | Param decorator: `AuthenticatedUser { id, email, fullName, roles, permissions, sessionId }` |

Permissions are loaded from the DB on each request (roles -> permissions), so role changes apply on the next request without re-login.

### CSRF origin check (runs first, for every route incl. `@Public`)

For unsafe methods (POST/PUT/PATCH/DELETE):
1. If `Origin` is present, it must equal one of `WEB_ORIGIN` (comma-separated, normalised scheme+host+port). `Origin: null` never matches.
2. Else if `Referer` is present, its origin must match.
3. If both are absent: allowed only when the request carries no `kb_session` cookie (server-to-server calls such as payment webhooks). A cookie-bearing request without either header is rejected.
Failure: 403 `FORBIDDEN` with `details.reason = "ORIGIN_MISMATCH"`. GET/HEAD/OPTIONS are never checked, so GET handlers must not change state. Same-origin calls through the Next rewrite send `Origin` automatically. Webhook senders must not send a foreign `Origin` header (they normally send none).

### `@CrossSiteCallback()` (TL decision on A05's request)

`@Public()` + `@CrossSiteCallback()` (from `@/common/contracts`) skips the Origin check and never reads the session cookie (`request.user` stays undefined). `@CrossSiteCallback()` without `@Public()` is ignored. Allowed on exactly one route: `POST /payments/sslcommerz/return/:outcome` (SSLCommerz posts the shopper back cross-site; payment is confirmed only by server-side validation). `src/modules/auth/cross-site-callback.spec.ts` enumerates every controller and fails if any other route uses it.

## 3. Endpoints

`SessionUser` = `{ id, fullName, email, phone, emailVerified, roles: string[], permissions: string[] }`. No response ever contains a password, hash or token.

| Method & path | Auth | Body | Success | Errors |
|---|---|---|---|---|
| POST `/auth/register` | public, limited | `{ fullName (2-80), email, phone (BD, normalised), password (8-128, letter+digit, no surrounding spaces) }` | 201 SessionUser + cookie; role `customer`; verification email; login listeners run | 400 `VALIDATION_FAILED`, 409 `EMAIL_TAKEN` (`fieldErrors.email`), 429 |
| POST `/auth/login` | public, limited | `{ email, password }` | 200 SessionUser + cookie; login listeners run | 401 `INVALID_CREDENTIALS` (same for unknown email and wrong password; dummy argon2 verify for unknown emails), 403 `ACCOUNT_SUSPENDED` (only after a correct password), 429 |
| POST `/auth/logout` | public | - | 204, session revoked, cookie cleared | - |
| GET `/auth/me` | session | - | 200 SessionUser | 401 |
| POST `/auth/verify-email` | public | `{ token }` | 200 `{ emailVerified: true }` | 400 `TOKEN_INVALID` (unknown, used, expired) |
| POST `/auth/verify-email/resend` | session | - | 202 `{ accepted: true }` (no-op if already verified; old tokens invalidated) | 429 |
| POST `/auth/password-reset` | public, limited | `{ email }` | 202 `{ accepted: true }` ALWAYS (no account enumeration) | 400 (malformed email), 429 |
| POST `/auth/password-reset/confirm` | public | `{ token, password }` | 204; token single-use; all sessions revoked; email marked verified; "password changed" email | 400 `TOKEN_INVALID` / `VALIDATION_FAILED` |
| POST `/auth/change-password` | session | `{ currentPassword, newPassword }` | 204; ALL sessions revoked and a fresh session cookie issued to the caller (hardening H4); notification email | 400 `VALIDATION_FAILED` (`fieldErrors.currentPassword`), 429 |
| GET `/auth/sessions` | session | - | 200 `[{ id, createdAt, lastSeenAt, expiresAt, ip, userAgent, current }]` | - |
| DELETE `/auth/sessions/:id` | session | - | 204 (own sessions only; clears cookie if current) | 404, 400 (not a UUID) |
| GET `/me/profile` | session | - | `{ id, fullName, email, phone, emailVerified, createdAt }` | - |
| PATCH `/me/profile` | session | `{ fullName?, email?, phone?, currentPassword? }` | 200 profile. Email change **requires `currentPassword`** -> `emailVerified=false` + verification email to the new address + other sessions revoked | 409 `EMAIL_TAKEN`, 400 `VALIDATION_FAILED` (`fieldErrors.currentPassword`), 429 |
| GET `/me/addresses` | session | - | `Address[]` (default first) | - |
| POST `/me/addresses` | session | `{ label? (default "ঠিকানা"), fullName, phone, division, district, upazila, addressLine (10-200), isDefault? }` | 201 Address. First address becomes default | 409 `ADDRESS_LIMIT` (20) |
| PATCH `/me/addresses/:id` | session | any subset; `isDefault: true` moves the default | 200 | 404 (not yours), 400 (`isDefault:false` on the default) |
| DELETE `/me/addresses/:id` | session | - | 204; deleting the default promotes the most recently updated remaining | 404 |
| POST `/me/addresses/:id/default` | session | - | 200 Address | 404 |

`Address` = `{ id, label, fullName, phone, division, district, upazila, addressLine, isDefault, createdAt, updatedAt }` (same fields as the storefront `Address` type).

Email links: `${APP_URL}/verify-email?token=...` and `${APP_URL}/reset-password?token=...`. **A08 must provide these two storefront pages** (they POST the token to the endpoints above).

### Admin

| Method & path | Permission | Notes |
|---|---|---|
| GET `/admin/customers?q&status&sort&page&pageSize` | `customers:read` | Users with the `customer` role. `q` searches name/email/phone. `sort` in `createdAt,-createdAt,fullName,-fullName,email,-email`. Item: `{ id, fullName, email, phone, status, emailVerified, orderCount, lastLoginAt, createdAt }` |
| GET `/admin/customers/:id` | `customers:read` | + `roles`, `addresses`, `recentOrders[10] { orderNumber, status, paymentStatus, grandTotal, createdAt }` (read-only Prisma) |
| PATCH `/admin/customers/:id/status` | `customers:write` | `{ status: ACTIVE|SUSPENDED, reason? }` -> `{ id, status, revokedSessions }`. Suspending revokes all sessions. Not on yourself (403). Staff targets also need `roles:manage`. Audited `user.status_change` |
| GET `/admin/staff?page&pageSize` | `roles:manage` | Users with any role other than `customer`: `{ id, fullName, email, status, roles[{id,name}], lastLoginAt, createdAt }` |
| GET `/admin/roles` | `roles:manage` | `[{ id, name, description, isSystem, permissions[], userCount, createdAt, updatedAt }]` |
| POST `/admin/roles` | `roles:manage` | `{ name (^[a-z][a-z0-9_]{1,39}$), description?, permissions[] }` -> 201. 409 on duplicate name; 400 on unknown permission keys. Audited `role.create` |
| PATCH `/admin/roles/:id` | `roles:manage` | `{ description?, permissions? }`. System roles -> 403 `ROLE_PROTECTED`. Audited `role.update` (before/after) |
| DELETE `/admin/roles/:id` | `roles:manage` | 204; system -> 403 `ROLE_PROTECTED`; assigned -> 409 `ROLE_IN_USE`. Audited `role.delete` |
| GET `/admin/permissions` | `roles:manage` | `[{ key, description }]` from the seeded table |
| PUT `/admin/users/:id/roles` | `roles:manage` | `{ roleIds: uuid[] }` replaces the user's roles -> `{ userId, roles }`. Not on yourself (403). 400 unknown role ids. Audited `user.roles_change` |

Role rules: system roles (customer, support, catalog_manager, order_manager, admin) are read-only (create a custom role to vary them). **No privilege escalation**: creating/editing/deleting a role, or granting/removing a role, requires the actor to hold every permission involved (`*` only by `*` holders). The last ACTIVE `admin` cannot lose the role (409 `LAST_ADMIN`). Every change writes an audit row inside the same transaction via `AuditService.record(..., tx)`.

## 4. Rate limiting

Hardening round (see `contracts/api-hardening.md`): login also locks per ACCOUNT (10 failed logins / 15 min, any IP) and per IP across emails (30 failed / 10 min); IPv6 keys use the /64; staff/admin sessions are 8 h idle / 7 d absolute; a role change revokes the user's sessions.

Auth limiter (fixed window), limits from A01's `AppConfig.throttle`: `THROTTLE_AUTH_LIMIT` per `THROTTLE_AUTH_TTL_MS` (default 5 per 60 000 ms), disabled with `THROTTLE_ENABLED=false`. Keys: register/login/password-reset = IP + email; verify-email and reset-confirm = IP; resend and change-password = user. 429 `RATE_LIMITED` + `Retry-After` header + `details.retryAfter`. The global `ThrottlerGuard` (120/min/IP) also applies. `@AuthThrottle()` from `common/throttle.ts` is not used because it is per-IP only (stricter than the contract).

Store (D11): `FallbackRateLimitStore` (`auth/rate-limiter.ts`, provider token `AUTH_RATE_LIMIT_STORE`). When A01's `RedisService.client` exists and its status is `ready`, counters live in Redis: one Lua script does `INCR` + `PEXPIRE` on the first hit (and repairs keys with no TTL), returning `[count, pttl]` atomically, so the limit is shared by every API instance. Keys: `kb:rl:auth:<login|register|reset|sensitive>:<sha256(caller key)>` (no IP/email in clear in Redis), always with a TTL. Without `REDIS_URL`, or while Redis is down or a command fails, it falls back to the per-process memory store (fails closed per instance, warning logged at most once a minute). Other modules can reuse it: `new FixedWindowLimiter(name, store, limit, windowMs, enabled)` (alias of `AuthRateLimiter`; A05 uses it for track-order); the old synchronous in-memory class is now `MemoryFixedWindowLimiter`.

## 5. MailService (for other modules)

```ts
constructor(private readonly mail: MailService) {} // import { MailService } from "../mail/mail.service"; MailModule is global
await this.mail.send({ to, template: "order-confirmation", data: { fullName, orderNumber, total, items: [{ name, quantity, lineTotal }], paymentMethod, trackUrl? } });
await this.mail.send({ to, template: "newsletter-confirm", data: { confirmUrl } });
```
Templates (Bengali, HTML + text, all data HTML-escaped, non-http links neutralised): `verify-email`, `password-reset`, `password-changed`, `order-confirmation`, `newsletter-confirm` (`mail/templates.ts`, typed per template). Every call writes an `EmailOutbox` row first (`PENDING`), then the transport runs:
- `MAIL_TRANSPORT=outbox` (default, dev/test): never sends; row -> `CAPTURED`.
- `MAIL_TRANSPORT=smtp`: DISABLED stub. Boot fails without `SMTP_HOST`, `SMTP_PORT`, `MAIL_FROM`; when configured every send fails and the row is marked `FAILED` with `lastError`. Enabling real email needs a provider account, sender domain (SPF/DKIM) and an SMTP client dependency (`nodemailer`) - **BLOCKER**.
`send()` returns `{ id, status }` and does not throw on delivery failure (callers must not fail business operations because of email). `EmailOutbox.data` contains one-time links: purge per retention policy (A02/A10).

## 6. AuthEventsService (login hook)

```ts
onModuleInit() { this.authEvents.onLogin(async ({ userId, req, res }) => { /* e.g. merge kb_cart guest cart */ }); }
```
Called after the session cookie is set, on register and login, sequentially and awaited. A throwing listener is logged at error level (`listenerIndex`, `userId`, error) and does not fail the login. `onLogin` returns an unsubscribe function.

## 7. Admin bootstrap (production)

```bash
cd backend
npm run db:seed          # roles/permissions must exist
ADMIN_PASSWORD='<12+ chars, upper, lower, digit, symbol>' npx tsx src/modules/users/cli/create-admin.ts --email owner@yourdomain --name "Owner Name"
# compiled image: ADMIN_PASSWORD=... node dist/modules/users/cli/create-admin.js --email ... --name ...
```
New user: ACTIVE, email verified, roles admin (+customer). Existing user: admin role added; `--reset-password` also replaces the password and revokes sessions. The password is accepted only via `ADMIN_PASSWORD` (a `--password` flag is refused). Weak passwords are refused. Writes an audit row `user.bootstrap_admin`. Verified on kb_a03 (weak password -> exit 1; valid -> created).

## 8. Phone OTP - BLOCKER (not implemented)

No SMS gateway account or sender ID exists. Only the interface `SmsOtpProvider` (`auth/otp/otp-provider.ts`) with the intended design is provided; there are no OTP endpoints and nothing simulates OTP. Needs: provider choice + credentials, schema request (PhoneOtp model, `User.phoneVerifiedAt`).

## 9. Environment variables (this module)

`WEB_ORIGIN`, `APP_URL`, `COOKIE_SECURE`, `MAIL_TRANSPORT`, `THROTTLE_*` (core, A01). Own optional keys: `COOKIE_DOMAIN`, `SESSION_IDLE_DAYS` (30), `SESSION_ABSOLUTE_DAYS` (90), `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` (smtp stub only); CLI: `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PASSWORD`. A01 owns `backend/.env.example`: please add the own keys there.

## 10. Known limits

- Limiter is shared through Redis only when `REDIS_URL` is set and connected; otherwise per instance.
- Account lockout is rate-based only (no permanent lock after N failures).
- Log redaction relies on A01's pino config; A03 code never logs tokens, passwords or cookies (verified by code review, not by a log-capture test).
