# Security audit V2 (security auditor, 2026-12-24)

Scope: tree `C:\Project\kb-features-v2` (branch `wip/features-v2`, uncommitted work), backend first, frontend second, deploy config.
Method: static code reading and greps, `npm audit` (read-only registry query), `npm view` for package legitimacy, git history search.
No product code was changed. No container, port, live site or external host was touched. The API was **not** run (no runtime proof was needed
for the findings below; everything marked "static" is read from code). No secret value was read or printed.

Severity: **Critical** exploitable now with data or money at risk / **High** fix before real customer data / **Medium** fix soon / **Low** hardening.

Counts: Critical 0, High 5, Medium 10, Low 12.

## What is already good (verified in code)

Deny-by-default global guard (`auth.guard.ts`), Origin/Referer CSRF check on every unsafe method, opaque 256-bit session token stored as SHA-256,
session rotation on login (fixation), sessions revoked on password reset/change and on suspension, argon2id (m=19 MiB, t=2, p=1) with a dummy-hash
burn for unknown emails, single-use reset/verify tokens (conditional update), 30-minute reset TTL, uniform login error, `whitelist + forbidNonWhitelisted`
on the global pipe, every `$queryRaw` is a tagged template (parameterised; no `$queryRawUnsafe`), sort fields allow-listed, no
`dangerouslySetInnerHTML` except JSON-LD with `<` escaped, media upload by magic bytes + random names + `nosniff` + sandbox CSP, privilege-escalation
rules in `roles.service.ts` (cannot grant what you lack, cannot edit own roles, last admin protected), payments confirmed only by server-side
SSLCommerz validation with tran_id, BDT and amount checks, `value_a` cross-check, live mode cannot be flipped by request data (hard-coded in
`compose.yml`), guest order token stored hashed and compared in constant time, guest-order claiming needs a verified email, per-user coupon limits
need login, no secrets in the repo or git history (only empty `.env.example` values), npm audit of the web app: 0 vulnerabilities, all dependency
names are real packages (including `cn` 0.5.2 and `shadcn`, both maintained by the shadcn account), lockfiles resolve only to registry.npmjs.org.

---

## HIGH

### H1. The live stack runs the API as the Postgres superuser; the least-privilege roles are not applied
- `deploy/local-tunnel/compose.yml:26,73,88,125` (`x-db-url` uses `POSTGRES_USER`, the image superuser, for migrate, bootstrap and the API); `deploy/db-roles.sql` is never run there.
- Exploit: any future SQL injection, SSRF-to-DB, or RCE in the API (AI-written code, 20+ modules) lands as superuser: `COPY ... TO PROGRAM` gives code execution in the db container, `pg_read_server_files`, drop of every table, reading of all PII and password hashes. With `kb_app` (DML only, no DDL, 15 s statement timeout) the same bug is far smaller.
- Fix: apply `db-roles.sql` to the live DB; give `migrate`/`bootstrap` the `kb_migrator` URL and the `api` the `kb_app` URL; keep `POSTGRES_USER` only for the db container itself. Also `REVOKE DELETE ON audit_logs FROM kb_app` (append-only audit).

### H2. Unlimited guest/COD order creation hoards stock; reserved stock is never released automatically
- `backend/src/modules/orders/orders.controller.ts:47-58` (`POST /orders`, `@OptionalAuth`, only the global 120/min/IP throttle), `orders.service.ts:65` (stock is decremented in the order transaction), `orders.service.ts:533` (`expireUnpaid` exists but nothing schedules it; it also only covers prepaid `PENDING_PAYMENT`; COD orders never expire). `order-risk.ts` is advisory only ("nothing is blocked automatically").
- Exploit: a script (or a competitor) fills a cart with each product at max quantity and posts COD orders at 120/min/IP, from many IPs far more. Every product shows "out of stock" within minutes; the owner has to cancel hundreds of fake orders by hand. Same with unpaid SSLCommerz orders. This is the most likely real-world attack on a Bangladesh COD shop.
- Fix: per-phone and per-email caps (e.g. max 3 open unconfirmed orders per phone/24 h, enforced in `place`), a tighter dedicated throttle on `POST /orders` (e.g. 5/10 min/IP), Cloudflare Turnstile on checkout, a scheduled `expire-unpaid` (cron or `setInterval` guarded by a Redis lock) and an auto-cancel or phone-confirmation hold for COD orders from first-time phones; flag REPEAT_PHONE orders as `ON_HOLD` instead of advisory.

### H3. Burst capacity is unproven and there is no load shedding (answer to "1000 sudden visitors")
- `backend/src/prisma/prisma.service.ts:9` (`new PrismaPg({connectionString})`: pg Pool default max 10, no `connectionTimeoutMillis`, no `statement_timeout` for the live role), `main.ts` (no `server.requestTimeout`; Node default 300 s), `deploy/local-tunnel/compose.yml:135-137` (API limited to 768 MB, one process, one origin on a home PC).
- What will probably happen (static reasoning, NOT load-tested): static/cached storefront pages survive; the API will not crash on 1000 visitors but 10 DB connections serialise everything, queue length grows without bound, requests hang instead of failing fast, and the in-memory/Redis throttle starts returning 429 to real users (see M6). Search (`products.service.ts:42-53`, `ILIKE '%q%'` over name, brand, sku, tags and variants, partly unindexed) and checkout are the first to stall. The home PC uplink and Cloudflare quick tunnel (no SLA, no WAF rules, no rate-limit rules) are the real ceiling.
- Fix: set pool `max` 20-30 with `connectionTimeoutMillis: 3000` and role-level `statement_timeout` (db-roles.sql already sets 15 s for `kb_app`); `server.requestTimeout = 30_000`; return 503 + `Retry-After` when the pool queue is long; run a k6/autocannon test (1000 virtual users: home, category, product, search, add-to-cart, checkout) against a snapshot before launch; move to a named tunnel with Cloudflare WAF rate-limit rules and "Under attack" ready, or a real VPS.

### H4. Staff/admin accounts are password-only with no per-account brute-force cap and 30-day idle sessions
- `auth.controller.ts:37-43` (login limiter key is `ip|email`), `auth.config.ts:46-47` (admin and customer sessions both 30 d idle / 90 d absolute), no MFA anywhere (`grep -i totp|mfa|2fa` = none).
- Exploit: the limiter allows 5 tries/min **per IP per email**, so a botnet of N IPs gets 5N guesses/min against `owner@...`; one IP can spray unlimited different emails (bounded only by the 120/min global bucket). A stolen admin cookie (malware, shared PC) stays valid for 30 days idle.
- Fix: add a second limiter keyed on email only (e.g. 10 failures/15 min then a 15 min lock plus a log line), mandatory TOTP for any user with a non-customer role, admin sessions 8 h idle / 7 d absolute with re-auth for role changes and refunds, optional IP-change revoke for staff.

### H5. Database backups are plaintext, on the same PC as the database, with no off-site copy
- `deploy/backup.sh:33-35` (plain `pg_dump --format=custom`), `deploy/local-tunnel/compose.yml:57` (`./backups:/backups` on the host disk), no gpg/age/openssl anywhere in the backup scripts; `umask 077` has no effect on a Windows bind mount.
- Exploit: ransomware or theft of the PC takes both DB and backups; any local user or malware reads names, phones, addresses, password hashes, email-outbox tokens (M1). A dead disk loses everything.
- Fix: encrypt each dump with `age` (public key on the PC, private key offline) before it leaves the container, copy daily to a second location (cloud bucket or external disk), test a restore monthly (`restore.sh` exists), enable BitLocker on the PC, restrict the folder with `icacls` to the owner.

---

## MEDIUM

### M1. Secrets-equivalent tokens stored in plaintext in the database, never purged
- `backend/src/modules/mail/mail.service.ts:44-48` stores `bodyText`, `bodyHtml` and `data` of every mail (reset link, verify link, newsletter confirm link with the raw token) in `email_outbox`; `common/idempotency.service.ts:98` stores the full response of `POST /orders` including the guest `accessToken` in `idempotency_keys.responseBody`. Nothing deletes either table (`purgeExpired` is never called).
- Exploit: anyone with read access to the DB, a backup (H5), or a SQL bug can use a still-valid verify (24 h) or newsletter token and read guest order tokens for 24 h+; the outbox keeps old links forever.
- Fix: do not persist the token in `data`/`bodyText`/`bodyHtml` (store a redacted body, or encrypt the column), strip `accessToken` before storing the idempotent response (store only order number and re-issue is not possible, so store the hash and return a fixed "already created" body), and add a purge job (outbox 30 d, idempotency 24 h, expired sessions/tokens 7 d).

### M2. No email is ever delivered in the live stack: account recovery and verification cannot work
- `mail/mail.transport.ts` (SMTP is a stub that throws), `compose.yml` `MAIL_TRANSPORT: outbox`.
- Impact: password reset, email verification and "claim my guest orders" are dead; the owner admin (`owner@example.test`) cannot recover a lost password through the UI. Customers who forget a password are locked out; support has to read links out of the DB (which is how tokens leak, M1).
- Fix: implement a real transport (nodemailer + a provider with SPF/DKIM) before real customers; until then document the manual recovery runbook and keep the admin password in the owner's password manager.

### M3. Stolen session becomes permanent account takeover (email change without re-authentication)
- `backend/src/modules/users/profile.service.ts:50` changes the account email without asking for the current password; `auth.service.ts:188-193` lets the new (unverified) email request a password reset.
- Exploit: attacker with a session cookie (XSS elsewhere, shared PC) sets email to their own, requests a reset, sets a new password; the victim is locked out. The old email gets no notification.
- Fix: require `currentPassword` for email/phone change, send a notice to the old address, require `emailVerifiedAt` for reset, revoke other sessions on email change.

### M4. No data-retention or purge jobs anywhere
- Searches for `@Cron`, scheduler, `purge`, `retention` found only the unused `purgeExpired`. Growing tables: `sessions`, `idempotency_keys`, `email_outbox`, `payment_events` (every bad webhook adds a row, `payments.service.ts:260-275`), `carts` (every anonymous add-to-cart creates one, `cart.service.ts:182`), `contact_submissions`, IPs on orders and sessions.
- Impact: slow DB over time, unbounded PII (IP, user agent, phone) without a retention policy, trivial storage-exhaustion DoS from many IPs.
- Fix: one nightly job (a `retention` CLI run by cron in the bootstrap image) with documented retention per table; anonymise order IP/UA after 90 days.

### M5. Unauthenticated webhook route does outbound calls and DB writes per request
- `payments.controller.ts:67-78` (`POST /payments/webhooks/:provider`, public), `payments.service.ts:250-275`, `sslcommerz.provider.ts` `verifyWebhook` (calls SSLCommerz `validate`/transaction query for any body containing a `val_id`/`tran_id`; each rejection writes a `payment_events` row, in sandbox up to 16 KB of the raw body).
- Exploit: a flood from many IPs makes the API hammer SSLCommerz with the store credentials (risk of the merchant account being rate-limited or flagged) and fills `payment_events`.
- Fix: allow-list SSLCommerz source IPs at Cloudflare/Caddy for this path, a stricter per-IP throttle (e.g. 30/min), skip the DB write for unknown `tran_id`, cap stored body to 2 KB, and de-duplicate by body hash.

### M6. Per-IP limits collide with carrier-grade NAT and the shared internal bucket can starve everyone
- `app.config.ts` defaults `THROTTLE_GLOBAL_LIMIT=120`/60 s per IP and 3000/min for all Next server catalogue calls together (`internal-caller.ts`).
- Impact: Bangladeshi mobile carriers put hundreds of users behind a few IPv4 addresses; a SPA page may issue 5-10 API calls, so legitimate shoppers get 429 during a campaign, while a bot only needs to burn the shared internal bucket (cache-missing catalogue URLs through the web app) to degrade every SSR page.
- Fix: raise the global limit to 300-600/min with tighter per-route limits on writes, key on IP + session/cart cookie when present, add Cloudflare rate-limit rules in front, watch 429 rate in logs.

### M7. Demo staff accounts (including `admin@example.test`) can be seeded onto the public live site
- `deploy/local-tunnel/compose.yml:81-104` (`SEED_DEMO_CATALOGUE` runs `seed-dev` with `NODE_ENV=development`, defeating the production guard at `backend/prisma/seed-dev.ts:153`), `seed-dev.ts:117-129` (admin, catalog-manager, order-manager, support, customer on `@example.test`, passwords from env; `=force` resets passwords and re-activates suspended accounts).
- Impact: five extra privileged accounts with predictable email names on an internet-facing shop; reset emails never arrive so the owner cannot rotate them by UI. I could not check the live DB (not allowed), so I do not know whether the flag is on.
- Fix: before real data, delete the `*@example.test` accounts (or suspend), set `SEED_DEMO_CATALOGUE=false`, and make `seed-dev` refuse when `DATABASE_URL` is not localhost regardless of `NODE_ENV`.

### M8. Coupon codes can be guessed; responses distinguish unknown, expired and used-up codes
- `cart.service.ts:463-487` (`POST /cart/coupon`, only the global throttle), `coupon-wallet` exposes public coupons by design.
- Exploit: scripted guessing of private/staff coupon codes at 120/min/IP, learning which exist from the `reason` in `details`.
- Fix: dedicated limit (10/10 min/IP and per cart), one generic message for not-found/expired, minimum code length/entropy for private coupons.

### M9. CSP keeps `unsafe-inline`, HSTS is not sent on the live tunnel
- `next.config.ts:14-15` (script and style `'unsafe-inline'`), `next.config.ts` header list has no HSTS ("left to hosting"), and the live path (Cloudflare quick tunnel) adds none. The CSP is only applied when `NODE_ENV=production`.
- Impact: no XSS sink was found, so the practical risk is low today, but any future unsafe sink is not contained, and a first visit over `http://` is downgradable.
- Fix: nonce-based CSP via proxy (Next 16 supports it with dynamic rendering for admin at least), set `Strict-Transport-Security` in Next headers when the request is https via `x-forwarded-proto` or in a Cloudflare Transform Rule.

### M10. CPU-heavy public endpoints with no dedicated limit
- `/_next/image` optimiser (`next.config.ts` `images.remotePatterns`, many `w`/`q` combos per URL), public search `ILIKE` (H3), server action `loadProductsBySlugs` (`src/lib/api/features-a13.actions.ts:14-16`, loads the whole catalogue per call, cached only if `api.listProducts` uses `use cache`, which I did not confirm).
- Fix: Cloudflare cache and rate rules for `/_next/image`, `search/suggestions`, server actions; restrict `images.qualities`/`deviceSizes`; make search use the trigram index only (`pg_trgm` on one concatenated column).

---

## LOW

- **L1** Rate-limit keys include the email (`auth.controller.ts:30,41,82`): one IP can probe unlimited emails via register (`EMAIL_TAKEN`, accepted by contract) and login at up to the global limit; reset timing differs (known user does DB writes and a mail insert, unknown returns at once, `auth.service.ts:193`). Add an email-agnostic IP limiter and a constant-time reset path.
- **L2** `LINK_RE` accepts `/\evil.example` (`content.dto.ts:33`: `\/(?!\/)\S*` passes a backslash; browsers read `/\` as `//`). Admin-entered banner links only; add `(?![\\/])`.
- **L3** Newsletter re-subscribe flips an UNSUBSCRIBED address back to PENDING and sends a mail each time (`communication.service.ts:79`), and `GET /newsletter/confirm` changes state (mail scanners can confirm). Keep UNSUBSCRIBED sticky and use POST for confirm.
- **L4** Cookie name `kb_session` has no `__Host-` prefix and `COOKIE_DOMAIN` is allowed (`cookie.util.ts:31-36`); use `__Host-kb_session` when no domain is set.
- **L5** Password policy is 8 characters, one digit, no breach check (`password.util.ts:35`); staff CLI is stronger. Raise to 10+ and block the top-10k list.
- **L6** Media: no EXIF stripping, no dimension or decompression cap, no re-encode (`media.service.ts:34-45`); admin-only, but customer-visible GPS metadata is possible. Re-encode with `sharp` and cap pixels.
- **L7** Dead or misleading code: `AuthThrottle` and `MemoryFixedWindowLimiter` are unused (`common/throttle.ts:34`, `rate-limiter.ts`), `PaymentsController` comment claims the sandbox is "dev-only" while the route is compiled into production (it is refused by `NODE_ENV`, fine, but remove the route from the prod build or gate it at module level).
- **L8** Supply chain hygiene: `shadcn` CLI is a runtime dependency of the web app (`package.json`, should be dev); `@scarf/scarf` postinstall (telemetry ping) runs in the API `deps`/`migrate` stages; GitHub Actions pinned to tags (`@v5`, `@v3`), not commit SHAs; `cloudflare/cloudflared:latest` and `redis:7.4-alpine`/`postgres:17-alpine` unpinned by digest (`compose.yml:158,170`). Backend `npm audit`: 4 high (`prisma` CLI tree: `effect`, `mysql2`) + 19 moderate (jest/glob/minimatch), all dev/CLI only and removed from the runtime image by FS-103; the `migrate` image still carries them.
- **L9** Live compose hardening gaps: `db` and `redis` lack `cap_drop`, redis has no password, `api`/`web` are not `read_only` (the prod compose is), `cloudflared` has no healthcheck (`compose.yml`). All are on an internal network; defence in depth only.
- **L10** `NEXT_PUBLIC_APP_MODE` defaults to `demo` (`src/config/app-mode.ts:7`), so a build that forgets the arg ships fake client-side auth; the Dockerfile default is `production`, so only manual builds are exposed. Invert the default.
- **L11** SSLCommerz validation and refund calls put `store_passwd` in the query string (`sslcommerz.provider.ts` `query()`); that is the provider API design and over TLS, but never log outgoing URLs. `sslcommerzReturn` redirects differently for known vs unknown `tran_id`, which leaks order existence to someone who can guess `KB-YYMMDD-xxxxxx-A1` (30 bits).
- **L12** Refunds and role changes have no dual control (`orders:refund` holder can refund up to the paid amount, audited). Consider a second approver above a threshold. Also: contact and newsletter forms rely on a honeypot only (no CAPTCHA); stock-alert listing matches by email (`stock-alerts.service.ts:101`), so an unverified account registered with a victim's address can list and delete the victim's alerts (verify email first).

---

## Answers to the owner's specific questions

- **Will 1000 visitors crash it?** Probably not crash, but it will slow and queue (H3), real users behind mobile NAT may see 429 (M6), and the home PC uplink is the ceiling. Not load-tested.
- **DDoS:** nothing in the app stops a distributed L7 flood; protection must come from Cloudflare rules (rate limiting, bot fight, Turnstile) because the tunnel origin is a home PC.
- **Future products API / real data:** keep all provider credentials server-side only (the current pattern is right), add the supplier host to `images.remotePatterns` and CSP deliberately, validate and size-cap every upstream response, never render upstream HTML (use text), run import jobs under a separate DB role, and re-run `npm view`/lockfile review for every new package (AI agents sometimes invent package names; all current ones are real).

## What I could not verify

- Runtime behaviour: I did not start the API, so session cookie flags, header output, rate-limit counters, CGNAT behaviour and throttle fail-over were read from code, not observed. The two-client FS-101 check is still unverified by me.
- The live site and containers (forbidden): actual Cloudflare settings, whether `SEED_DEMO_CATALOGUE` is on, live DB roles, uploads volume permissions, Windows disk encryption (BitLocker), backup folder ACLs, Docker Desktop host exposure.
- `.env.live` and `backend/.env` contents (not read): secret strength, whether `INTERNAL_API_SECRET`/`STOREFRONT_REVALIDATE_SECRET` are set.
- Whether `api.listProducts` in the web app is wrapped in `use cache` (affects M10) and the exact SSLCommerz live host/IP list.
- Penetration-level checks: no fuzzing, no race-condition testing (coupon redemption and stock decrement use row locks and conditional updates, but I did not exercise concurrency), no review of the generated Prisma migrations beyond names.
- Security test coverage: unit/e2e specs exist for guard, origin, roles, sessions, rate limits, payments, orders, and a QA auth matrix; I did not run them, and I found no dedicated IDOR test for wishlist, addresses and stock-alerts.
