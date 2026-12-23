# Agent 03 - Authentication and Users

## Status: DONE (2026-12-23); follow-ups listed under Next

## Done
- auth: global AuthGuard (APP_GUARD; default deny; @Public/@OptionalAuth/@RequirePermissions with "*" and "resource:*"; CSRF Origin/Referer check incl. the no-header/no-cookie webhook rule), SessionService (SHA-256 hashed tokens, 30 d sliding / 90 d absolute, ACTIVE users only, roles+permissions loaded per request), AuthService/controller (register, login, logout, me, verify-email + resend, password-reset + confirm, change-password, sessions list/revoke), IP+email limiter from AppConfig.throttle.auth, AuthEventsService.onLogin, OTP interface only.
- mail: MailService.send (EmailOutbox row always; outbox -> CAPTURED; smtp disabled stub -> FAILED), Bengali templates verify-email, password-reset, password-changed, order-confirmation, newsletter-confirm.
- users: /me/profile, /me/addresses (CRUD, one default, ownership 404), /admin/customers (list/detail/status), /admin/staff, CLI src/modules/users/cli/create-admin.ts.
- roles: /admin/roles CRUD (system roles read-only, no escalation, LAST_ADMIN), /admin/permissions, PUT /admin/users/:id/roles; audit rows in the same transaction.
- app.module.ts registration (logged in SHARED_EDITS.md). A09 throttle request: A03 part DONE in DECISION_LOG.
- Docs: engineering/contracts/api-auth.md.

## Done (session 2, after limit reset)
- D11 Redis: auth limiter now uses `FallbackRateLimitStore` (token AUTH_RATE_LIMIT_STORE): Redis via A01 RedisService when client status is ready (atomic Lua INCR+PEXPIRE, keys `kb:rl:auth:<name>:<sha256>`), in-memory fallback when REDIS_URL unset / Redis down. `FixedWindowLimiter` export = async store-backed limiter (A05 track-order uses it); old sync class renamed `MemoryFixedWindowLimiter`.
- CrossSiteCallback (TL decision on A05 request): decorator added to common/contracts/auth.ts (SHARED_EDITS logged); guard honours it only with @Public (no Origin check, no session read); spec enumerates all controllers -> exactly POST /payments/sslcommerz/return/:outcome. DECISION_LOG marked A03 DONE.
- Fixed e2e isolation: users.e2e deletes non-system roles left by earlier runs.

## Evidence
- `cd backend && npx jest --config jest.config.cjs src/modules/auth src/modules/users src/modules/roles src/modules/mail` -> 7 suites, 104/104 pass.
- `DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a03 npx jest --config test/jest-e2e.config.cjs --runInBand test/auth.e2e-spec.ts test/users.e2e-spec.ts test/auth-redis.e2e-spec.ts` -> 3 suites, 28/28 pass (auth-redis uses REDIS_URL=redis://127.0.0.1:6379/14, Docker kb-redis, FLUSHDB of DB 14 only; proves a shared counter across two app instances).
- `npx tsc --noEmit -p tsconfig.json` -> 0 errors (whole backend at time of run). `npx eslint` on my files -> clean; prettier applied.
- CLI smoke on kb_a03: weak ADMIN_PASSWORD -> exit 1; valid -> "Admin created".

## Next (exact)
1. A01: add COOKIE_DOMAIN, SESSION_IDLE_DAYS, SESSION_ABSOLUTE_DAYS, SMTP_HOST/PORT/USER/PASS, MAIL_FROM, ADMIN_EMAIL/NAME/PASSWORD to backend/.env.example (A01 owns it).
2. A08: storefront pages /verify-email?token= and /reset-password?token= (call POST /auth/verify-email and /auth/password-reset/confirm).
3. Production: set REDIS_URL so the auth limiter is shared (implemented; falls back to per-instance memory otherwise).
4. Optional: log-capture test proving no secrets in logs (currently verified by review only).

## Blockers
- No SMS provider: phone OTP is interface-only (no endpoints).
- No mail provider / SMTP client dependency: smtp transport is a disabled stub; all email goes to EmailOutbox.

## Processes / resources
- No servers started. DB kb_a03 (UTF8) recreated, migrated, reference-seeded; contains e2e test data plus cli@example.test admin from the CLI smoke.
