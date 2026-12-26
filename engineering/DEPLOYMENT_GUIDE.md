# Deployment guide

**Status: prepared, not activated.** No hosting, domain, registry, database or secrets exist (blocker B6). Nothing in
the repository can deploy as committed: `deploy.yml` stops at preflight until an owner configures a GitHub
Environment. No infrastructure was created and nothing was deployed. This guide is the checklist to go live.

**Live demo now (2026-12-23, owner decision, A11):** the site runs on the owner's own PC with Docker Compose in
production mode and is public only through a Cloudflare quick tunnel (random `https://<words>.trycloudflare.com` URL,
changes on every tunnel restart). Runbook: `engineering/DEPLOY_LOCAL_TUNNEL.md`; files in `deploy/local-tunnel/`
(compose project `kroybela-live`; `TRUST_PROXY=1` verified through the tunnel). The rest of this guide stays the
reference for a real server later.

Earlier frontend-only notes: `docs/DEPLOYMENT.md` (still valid for headers/rollback of the web part).

## 1. Target topology (reference)

```
Internet --TLS--> reverse proxy / CDN (HSTS, TLS certs, X-Forwarded-For, request size limit, optional WAF)
                    |
                    v
                 web  (Next.js, kroybela-web, :3000)  -- /api/v1/*, /media/* rewrites -->  api (NestJS, :4000)
                                                                                           |
                                                     managed PostgreSQL 17 (kb_app role) <-+
                                                     Redis 7.4 (rate limits, D11)        <-+
one-off jobs:  migrate (kroybela-api-migrate, kb_migrator role)   backup (pg_dump, kb_backup role)
```

- Only the proxy is public. `api` and `db` are on a private network (`docker-compose.prod.yml` binds 127.0.0.1).
- PostgreSQL: a managed service with automated daily backups + point-in-time recovery is strongly recommended; the
  compose `db` service (profile `local-db`) is for a single-VM budget setup only.
- Uploaded media live in the `uploads` volume (`MEDIA_ROOT=/app/uploads`). Back it up with the database
  (BACKUP_AND_RECOVERY.md) or move to object storage before running more than one API instance.
- Redis (D11) holds the shared rate-limit counters; it needs no persistence (`--save "" --appendonly no`). Use a managed
  Redis with TLS + auth (`rediss://`) or the `redis` service in `docker-compose.prod.yml` (private network only).
- Scaling beyond one API instance additionally needs shared media storage (object storage); sessions are in the DB and
  limits in Redis, so no sticky sessions are needed.

### Client IP and rate limits (must be configured correctly)

All browser API calls pass through Next (rewrite) and server components call the API directly, so the API's TCP peer
is always the web container. Next's rewrite proxy passes an incoming `X-Forwarded-For` through unchanged and adds no
hop of its own.

- Put a TLS proxy in front of `web` that **overwrites or appends** `X-Forwarded-For` with the real client address.
- Set `TRUST_PROXY=1` on the API (trust exactly the web hop). Then `req.ip` = the address the TLS proxy wrote.
- Never expose `web` directly to the internet with `TRUST_PROXY` enabled (clients could forge XFF).
- With `TRUST_PROXY=false` every request appears to come from the web container: one shared rate-limit bucket for the
  whole site (see SECURITY_REVIEW / DEFECTS FS-101). Server-side calls from Next must forward the client's
  `x-forwarded-for` (FS-101, A08 in progress).
- Confirmed topology (D14, A10 2026-12-23): TLS proxy **appends** the client socket address to `X-Forwarded-For`
  (nginx: `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` or overwrite with `$remote_addr`),
  Next passes it through, API `TRUST_PROXY=1` takes the right-most entry = the address the TLS proxy wrote. A client
  cannot spoof it: any XFF it sends ends up to the left of the proxy's entry. With two proxies in front (CDN + nginx),
  use `TRUST_PROXY=2` only if both append.
- Internal caller (D15): cached public catalogue GETs from Next cannot forward a visitor XFF. Set the same
  `INTERNAL_API_SECRET` (32-256 chars, generated, e.g. `openssl rand -base64 48 | tr -d '\n/+='`) in `api.env` **and**
  `web.env` (runtime only, never a build arg or `NEXT_PUBLIC_*`); those calls then use a separate bucket of
  `THROTTLE_INTERNAL_LIMIT` (default 3000) per window instead of the web container's IP bucket. Rotate by updating both
  files and restarting api and web together (a mismatch only drops those calls back to the per-IP bucket).

## 2. One-time setup checklist

1. Business decisions: hosting provider, domain, email provider (B5), payment provider (B2), shipping/tax rules (B3).
2. Database: create the database (UTF8), run `deploy/db-roles.sql` as admin, set passwords for `kb_migrator`, `kb_app`, `kb_backup` out-of-band.
3. Host (or platform): Docker Engine + Compose v2, PostgreSQL 17 client tools (for `backup.sh`), a deploy-only Unix user
   with access to Docker, firewall allowing only 80/443 (+ SSH from a restricted range).
4. In `$DEPLOY_PATH` on the host create, `chmod 600`:
   - `api.env`: `DATABASE_URL` (kb_app), `WEB_ORIGIN=https://<domain>`, `APP_URL=https://<domain>`, `TRUST_PROXY=1`,
     `REDIS_URL`, `MAIL_TRANSPORT`, `MAIL_FROM`, `SMTP_*` (when B5 is resolved; until then `outbox`), `STOREFRONT_REVALIDATE_URL=http://web:3000/api/revalidate`,
     `STOREFRONT_REVALIDATE_SECRET`, `PAYMENT_SANDBOX_ENABLED=false`, `MEDIA_ROOT=/app/uploads`. Full list: ENVIRONMENT_VARIABLES.md.
   - `migrate.env`: `DATABASE_URL` with `kb_migrator`.
   - `backup.env`: `DATABASE_URL` with `kb_backup`, `BACKUP_DIR`, `RETENTION_DAYS`, optional `BACKUP_UPLOAD_CMD`.
   - `web.env` (optional): `STOREFRONT_REVALIDATE_SECRET` (same value as in `api.env`); the web service loads it if present.
5. TLS proxy: forward `https://<domain>` -> `127.0.0.1:3000`; add `Strict-Transport-Security: max-age=31536000; includeSubDomains`;
   limit request body (e.g. 10 MB; media uploads are capped at 5 MB by the API); set `X-Forwarded-For`/`X-Forwarded-Proto`.
6. Registry: create a registry namespace and a push token.
7. GitHub: create Environments `development`, `staging`, `production`; production: required reviewers + deployment
   branch `main`. Add per-environment variables (`DEPLOY_ENABLED=true`, `REGISTRY`, `PUBLIC_URL`, `API_INTERNAL_URL=http://api:4000`,
   `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PATH`, optional `NEXT_PUBLIC_ERROR_REPORT_URL`) and secrets (`DEPLOY_SSH_KEY`,
   `DEPLOY_KNOWN_HOSTS` from `ssh-keyscan` verified out-of-band, `REGISTRY_USERNAME`, `REGISTRY_PASSWORD`).
8. First deploy to staging (below), then create the first admin:
   `docker compose -f docker-compose.prod.yml run --rm -e ADMIN_PASSWORD api node dist/modules/users/cli/create-admin.js --email <owner email> --name "<name>"`
   (export `ADMIN_PASSWORD` in the shell first; never on the command line). Run `npm run db:seed` once via the migrate image:
   `docker compose -f docker-compose.prod.yml --profile migrate run --rm migrate npx tsx prisma/seed.ts`. **Never run `seed-dev.ts` outside development.**
9. Schedule backups (cron/systemd timer) and a monthly restore drill (BACKUP_AND_RECOVERY.md). Configure monitoring (section 5).

## 3. Release procedure

1. Merge to `main` with green CI.
2. Actions -> "Deploy (manual)" -> environment `staging`, ref = commit SHA, `run_migrations=true`.
3. Verify staging: `deploy/healthcheck.sh https://staging.<domain>`, smoke test login, browse, add to cart, COD order,
   admin order list. Optionally run Playwright against it: `E2E_BASE_URL=https://staging.<domain> npx playwright test --project=chromium-desktop`
   (uses synthetic accounts; do not run against production).
4. Same SHA to `production`; approve the environment gate.
5. The deploy job runs `deploy-host.sh`: pre-migration backup -> `prisma migrate deploy` -> rollout -> health check ->
   automatic container rollback if unhealthy -> public health check.

### Migration rules (zero/low downtime)

- Migrations must be **backward compatible with the previous app version** (expand/contract): add nullable columns or
  columns with defaults, new tables, new indexes (`CREATE INDEX CONCURRENTLY` in a separate migration for big tables);
  remove or rename only in a later release after no running version uses the old shape.
- `prisma migrate deploy` is never run on API boot; only the migrate job runs it, once per release.
- Destructive data migrations need an explicit backup label and a written rollback plan in the PR.

## 4. Rollback

| Situation | Action |
|---|---|
| New version unhealthy right after rollout | automatic: `deploy-host.sh` restarts the previous image tag; investigate logs |
| Bug found later, schema compatible | run deploy.yml with `rollback_to=<previous sha>` (no migrations), or on the host `IMAGE_TAG=$(cat .previous-tag) docker compose -f docker-compose.prod.yml up -d api web` |
| Migration broke data or is incompatible | stop the API (`docker compose ... stop api web`, maintenance page at the proxy), restore the `pre-<sha>` backup into a NEW database with `restore.sh`, verify, switch `DATABASE_URL` (or restore in place with `ALLOW_NON_EMPTY_TARGET=yes`), redeploy the previous tag. Orders placed after the backup must be reconciled manually from logs/payment provider. |
| Web only (frontend regression) | web image is per environment and immutable: roll back the image; do not edit env vars on a running build (`NEXT_PUBLIC_*` are baked in) |

## 5. Observability and monitoring

**Logs.** API: pino JSON to stdout, one line per request with `requestId`, method, masked URL, status, latency;
errors at level `error` with stack; request bodies, cookies, auth headers, passwords and tokens redacted
(`backend/src/common/logger.config.ts`). The `X-Request-Id` header is returned to clients and included in error bodies,
so a customer-reported error can be traced. Web: Next server logs to stdout; browser errors to
`NEXT_PUBLIC_ERROR_REPORT_URL` when set. Docker `json-file` rotation (20 MB x 5) is set in `docker-compose.prod.yml`;
ship stdout to the chosen log platform (retention decision: business, B6; suggest 30 days, no PII beyond what the
redaction leaves).

**Health.** `GET /health` (liveness, no dependencies) for container restarts; `GET /health/ready` (DB `SELECT 1`,
2 s timeout, 503 `NOT_READY`) for load balancers/readiness. Web: `GET /robots.txt` (container healthcheck) and `GET /`.

**Monitoring example.** `deploy/monitoring/prometheus.example.yml` + `alerts.example.yml` (blackbox probes of `/`,
`/api/v1/content/site`, internal `/health/ready`, TLS expiry). Any uptime vendor can run the same probes.

**Log-based alerts to configure** (queries depend on the platform):

| Alert | Condition | Severity |
|---|---|---|
| API 5xx rate | > 2% of requests or > 20/5 min with `level=error` | critical |
| Readiness failing | `/health/ready` 503 for 2 min | critical |
| Auth abuse | > 50 `RATE_LIMITED` on auth routes / 10 min, or a spike of 401 on `/auth/login` | warning |
| Payment webhook rejected | any signature `MISMATCH`/`STALE` log from payments | warning |
| Origin mismatch spike | many 403 `ORIGIN_MISMATCH` (misconfigured `WEB_ORIGIN` or CSRF attempts) | warning |
| Backup missing | no new `kroybela-*.dump` in 26 h, or backup job exit != 0 | critical |
| Disk | data/backup volume > 80% | warning |

## 6. Incident response runbook

**Roles.** Incident lead (decides, communicates), operator (hands on keyboard), business contact (customers,
payment provider). Owner names and on-call rota: business decision (B6), fill in before launch.

**Severity.** SEV1 site down / checkout broken / data exposure; SEV2 major feature degraded (admin, search, emails);
SEV3 minor.

1. **Detect & declare** (0-5 min): alert or report -> open an incident note (time, symptom, severity).
2. **Triage** (5-15 min):
   - `deploy/healthcheck.sh https://<domain> ` from outside; on the host `sh healthcheck.sh http://127.0.0.1:3000 http://127.0.0.1:4000`.
   - `docker compose -f docker-compose.prod.yml ps` and `logs --since 30m api web`; search by `requestId` from the customer's error.
   - DB: provider console (connections, CPU, storage); `/health/ready`.
   - Was there a deploy? `tail deploy-history.log`.
3. **Mitigate first**: recent deploy -> rollback (section 4); DB down -> provider failover/restore; traffic abuse ->
   block at the proxy/WAF, lower limits; payment provider outage -> disable that method in admin settings (COD keeps working).
4. **Security incident** (suspected breach, leaked secret, data exposure): preserve logs (copy before rotation);
   rotate affected secrets (`DATABASE_URL` passwords via `ALTER ROLE ... PASSWORD`, SMTP, revalidate secret, registry
   and SSH keys); revoke all sessions if session theft is suspected
   (`DELETE FROM sessions;` forces everyone to log in again; or per user via admin); check `audit_logs` for staff
   actions; involve the business owner for legal notification duties under Bangladesh law (legal review required).
5. **Communicate**: status to stakeholders every 30 min for SEV1; customer-facing notice text approved by the business.
6. **Recover & verify**: health checks green, smoke test checkout, check orders created during the incident.
7. **Postmortem** within 5 working days: timeline, root cause, what worked, action items with owners. Blameless.
