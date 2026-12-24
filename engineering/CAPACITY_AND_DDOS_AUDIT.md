# Capacity, DDoS and abuse audit (KroyBela)

Date 2026-12-24. Tree audited: `C:\Project\kb-features-v2` (wip/features-v2, 20 features on top of the live commit 74605a1). Live compose: `deploy/local-tunnel/compose.yml`. Method: code and config reading plus one tiny measured smoke (20 users, 30 s, API only, local throwaway DB). No traffic was sent to the live site. Every number is marked **[measured]** or **[estimate]**. Nothing about the Cloudflare dashboard is claimed as already on: the repo cannot show it.

Machine (measured with Windows APIs): Intel i5-12400 (6 cores / 12 threads), 15.8 GB RAM, Docker Desktop VM = 12 CPUs / 8 GB, 20.9 GB free on C:.

## 1. Origin exposure
- Published ports of project `kroybela-live` (compose + `docker ps`): **only** `127.0.0.1:3390 -> web:3000` (compose.yml:182). db 5432, redis 6379, api 4000 are not published. cloudflared makes an outbound tunnel; no router port-forward needed. The origin IP is not in DNS if the hostname is a tunnel CNAME (owner must confirm in Cloudflare DNS: no A/AAAA record to the home IP).
- Consequence: a DDoS cannot hit the PC directly; it reaches the PC only through Cloudflare. Layer-3/4 floods are absorbed by Cloudflare automatically. Application-layer (HTTP) floods arrive at the app only if not blocked or cached at Cloudflare.
- Anyone on the same PC or LAN-side process can reach 127.0.0.1:3390 and could forge `X-Forwarded-For` (TRUST_PROXY=1 trusts the last hop). Local only; acceptable.
- Single point of failure: one PC. Power cut, ISP outage, Windows Update reboot, sleep, Docker Desktop not auto-starting, disk full. `restart: unless-stopped` (compose.yml hardening block) restarts containers only after Docker itself runs; nothing starts Docker/start.ps1 at boot (DEPLOY_LOCAL_TUNNEL.md only suggests a manual scheduled task; none found with `schtasks`). No UPS, no second origin. Restart policy does not restart an unhealthy-but-running container (no autoheal).

## 2. Cloudflare checklist for the owner (dashboard.cloudflare.com, domain kroybela.dpdns.org)
Steps are short on purpose. Free plan limits can change; if a screen differs, the idea stays the same.

| # | Path | Value | Why (Bengali) |
|---|---|---|---|
| 1 | DNS -> Records | kroybela record = CNAME to `<id>.cfargotunnel.com`, **Proxied (orange cloud)**. Delete any A/AAAA record with your home IP. | আসল IP লুকানো থাকবে |
| 2 | SSL/TLS -> Overview | Full (strict) (tunnel is encrypted anyway; never "Flexible") | ট্রাফিক এনক্রিপ্টেড |
| 3 | SSL/TLS -> Edge Certificates | Always Use HTTPS = On; Automatic HTTPS Rewrites = On; Minimum TLS = 1.2; TLS 1.3 = On | HTTP থেকে HTTPS এ নেবে |
| 4 | SSL/TLS -> Edge Certificates -> HSTS | Enable, max-age 6 months, include subdomains Off, preload Off (turn up later). The app sends **no HSTS** (next.config.ts:62 leaves it to the host). | ব্রাউজার সবসময় HTTPS ব্যবহার করবে |
| 5 | Security -> Settings | Browser Integrity Check = On; Security Level = Medium (High during an attack); Challenge Passage = 30 min | খারাপ ব্রাউজার আটকাবে |
| 6 | Security -> Settings (or Bots) | Bot Fight Mode = On. **After switching on, test the SSLCommerz sandbox payment (IPN is a server-to-server POST to `/api/v1/payments/...`). If the IPN stops, turn Bot Fight Mode off and use rule 9 instead.** | বট আটকাবে, কিন্তু পেমেন্ট কলব্যাক ভেঙে গেলে বন্ধ করুন |
| 7 | Security -> WAF -> Managed rules | Cloudflare Managed Ruleset = Deploy (default on for Free; verify). Leave "HTTP DDoS attack protection" at default (always on, do not disable). | পরিচিত আক্রমণ আটকাবে |
| 8 | Security -> WAF -> Rate limiting rules -> Create | Free plan allows about 1 rule (period 10 s, by IP). Expression: `(http.request.uri.path starts_with "/api/v1/auth") or (http.request.uri.path starts_with "/api/v1/orders") or (http.request.uri.path starts_with "/api/v1/checkout") or (http.request.uri.path starts_with "/api/v1/cart/coupon")`, **20 requests / 10 s per IP**, action Block, duration 10 s (longer on paid plans: 10 min). Search (`/api/v1/products?q=`) needs a 2nd rule (Pro): 30 req / 10 s. | লগইন/অর্ডার/চেকআউটে বেশি রিকোয়েস্ট দিলে ব্লক |
| 9 | Security -> WAF -> Custom rules | (a) Block when path contains `/.env`, `/.git`, `/wp-`, `/xmlrpc.php`, `/phpmyadmin`, `/admin.php`. (b) Managed Challenge for `/admin*` and `/api/v1/auth/*` when `ip.geoip.country ne "BD"` (skip if you travel). (c) Managed Challenge when `cf.threat_score gt 14` (Free plan field). | বট স্ক্যান আটকাবে |
| 10 | Zero Trust -> Access -> Applications -> Add self-hosted | Protect `kroybela.dpdns.org/admin*` **and** `/api/v1/admin*` with an email one-time-PIN policy for the owner/staff emails only (free up to 50 users). Test staff login after. | এডমিন প্যানেল শুধু আপনার ইমেইলে খুলবে (সবচেয়ে বড় সুরক্ষা) |
| 11 | Caching -> Cache Rules -> Create | Rule A: path starts with `/_next/static/` or `/media/` or `/_next/image` -> Eligible for cache, Edge TTL = Use origin (they send immutable), Browser TTL = Use origin. Rule B (optional): GET and path starts with `/api/v1/products` or `/api/v1/categories` or `/api/v1/brands` or `/api/v1/campaigns/active` or `/api/v1/content` -> Eligible, Edge TTL 60 s. **Never** cache `/api/v1/cart`, `/auth`, `/orders`, `/checkout`, `/me`, `/payments`, `/admin`. Do not cache HTML pages until origin headers are checked (not verified here). | ছবি/JS/ক্যাটালগ Cloudflare থেকেই যাবে, আপনার PC তে আসবে না |
| 12 | Speed -> Optimization | Brotli = On, HTTP/3 = On (defaults). Rocket Loader / Auto Minify = Off (can break Next). | |
| 13 | Notifications -> Add | Alerts: "HTTP DDoS Attack Alert", "Tunnel health" (Zero Trust -> Networks -> Tunnels -> your tunnel), "Origin error rate" if offered. Send to owner email. | আক্রমণ বা সাইট বন্ধ হলে ইমেইল পাবেন |
| 14 | During an attack | Security -> Settings -> Security Level = **I'm Under Attack**; or Security -> Events to see what is blocked. Switch back after. | জরুরি সুইচ |
| 15 | Outside Cloudflare | Free uptime monitor (e.g. UptimeRobot) on `https://kroybela.dpdns.org/robots.txt` every 5 min + SMS/email. | সাইট ডাউন হলে জানবেন |

## 3. Application rate limits (inventory)
Limits keyed by `req.ip` (Express, TRUST_PROXY=1 -> right-most X-Forwarded-For = the address Cloudflare appended). Verified in Next's proxy code (`node_modules/next/dist/server/lib/router-utils/proxy-request.js:30-45`): no `xfwd`, so XFF passes through unchanged. The app does not read `CF-Connecting-IP`; with one trusted hop the right-most XFF equals it, so this is correct **as long as only cloudflared can reach `web`** (true today). Using `CF-Connecting-IP` is not needed.

| Scope | Limit / window | Where |
|---|---|---|
| Global default, every handler | 120 / 60 s per IP **per handler** (key = class+handler+IP, `@nestjs/throttler` `generateKey`) | app.config.ts:137, app.module.ts:41-50, common/throttle.ts |
| Internal Next caller (catalogue GETs, no XFF) | 3000 / 60 s shared bucket | THROTTLE_INTERNAL_LIMIT, common/internal-caller.ts |
| Login / register / password reset | 5 / 60 s per **IP + email** (one limiter each) | auth.controller.ts:33,41,86; auth.config.ts |
| verify, reset-confirm, resend, change-password | 5 / 60 s per IP (or user) | auth.controller.ts:66-110 |
| Track order | 10 / 10 min per IP | orders.controller.ts:82, orders.config.ts:38 |
| Contact, newsletter | 5 / 10 min per IP | communication.rules.ts:30 |
| Stock alert | 10 / 10 min per IP + per-email cap | stock-alerts.controller.ts:9 |
| Health | skipped (not routed publicly: Next only rewrites `/api/v1/*` and `/media/*`) | health.controller.ts:17 |

Routes with **no dedicated limit** (only the 120/min/handler default) that need one:
1. `POST /orders` (COD order spam, fake orders, stock locking): add 5 / 10 min per IP and per phone; add Turnstile.
2. `POST /cart/coupon`, `POST /checkout/quote`, `GET /cart/coupons*` (coupon-code guessing): 10 / min per IP.
3. `POST /cart/items` with no cookie creates a DB cart row every call (cart.service.ts:179): measured 120 rows in one second from one IP before the 429 wall; per-IP only. Needs a lower cookie-less limit (e.g. 20 / min) and a cleanup job.
4. `POST /auth/login`: stuffing with many emails from one IP is **not limited** (measured: 60 x 401, no 429, because the key includes the email). Add a per-IP-only bucket (e.g. 20 / 10 min) plus per-email-only (10 / hour, all IPs).
5. `GET /products?q=` and `/search/suggestions` (the heaviest public query): 30 / min per IP.
6. `POST /reviews`, wishlist, `PUT /deals`: authenticated, rely on global only.
7. Admin routes (`/admin/*`): global only. Add 60 / min per user and the Cloudflare Access rule above.
8. `POST /payments/webhooks/*`, `/sslcommerz/return/*`: public, signature-checked; global per IP applies, fine.
9. `/media/:file` (disk reads through API): global only; cache it at Cloudflare (rule 11A).

Store behaviour when Redis is down (throttler-storage.ts, rate-limiter.ts:99-110, track-limiter.ts:55-70): **fail to per-process memory, not open**, counters reset on restart. Risk: ioredis `commandTimeout: 1000`, `enableOfflineQueue: true` (redis.service.ts:18-20): while Redis is down every limited request waits up to ~1 s per Redis call (global guard + auth limiter) before falling back, so an outage turns into a latency storm under load **[estimate: +1-2 s per request]**. Also Redis `maxmemory 128mb allkeys-lru`: a bot flood of unique keys can evict honest counters.
Other limiter weaknesses: (a) the global tracker is `clientIp()` and bypasses the library's IPv6 /64 normalisation, so an IPv6 attacker rotating addresses inside one /64 gets unlimited buckets; (b) Bangladeshi mobile carriers use CGNAT, so many real users share one IP and one 120/min bucket; keep Cloudflare rules generous per IP and rely on cookies/Turnstile for the sensitive forms; (c) auth limiter 5/min means a shared-IP shop customer typing a wrong password can be blocked only per email, which is fine.

## 4. Capacity limits
- **Processes**: API = 1 Node process (`node dist/main.js`, no cluster, no replicas); web = 1 `next start` process (`start.sh`, no `output: standalone` unless built with NEXT_OUTPUT). Each is single-threaded for JavaScript. Max useful = 1 core each for JS **[estimate]**; the box has 12 threads idle.
- **DB**: `new PrismaPg({connectionString})` (prisma.service.ts:9) with no pool options = `pg` default **max 10 connections, no connection timeout** [estimate from pg defaults; verify]. Postgres 17 defaults: `max_connections=100`, `shared_buffers=128MB` (compose has no `-c` tuning). 10 of 100 used: safe from exhaustion, but when 10 queries are slow the rest queue unbounded (no `connectionTimeoutMillis`, no `statement_timeout`): latency grows instead of failing fast.
- **Redis**: one shared ioredis connection; ~1-3 round trips per request (sub-millisecond locally) **[estimate]**. Not a bottleneck.
- **Bodies**: no custom limits -> Express defaults (json/urlencoded 100 kB). Uploads capped at 5 MB, 1 file (media.controller.ts:46, image-sniff.ts:3), admin only.
- **Timeouts (slowloris)**: API `keepAliveTimeout` 65 s, `headersTimeout` 66 s (app.config.ts:106,113): very generous; no `requestTimeout`/`maxConnections` override (Node default 300 s). Behind Cloudflare, slowloris cannot reach the origin directly, so acceptable; the Next side uses its defaults. Server-side Next -> API calls time out at 15 s (`apiFetch` timeoutMs 15000, src/lib/api/client.ts:80); proxy middleware lookups 2.5 s and fail open.
- **Pagination**: `PageQueryDto` caps pageSize at 100 (pagination.ts:9-10). Not capped: `textMatch` pulls up to 5000 ids (products.service.ts:20,41-52), `q` max 100 chars.
- **Expensive queries**:
  - Search: `ILIKE '%q%'` over name, name_en, brand, sku, `array_to_string(tags)` and variant SKU with OR (products.service.ts:41-52). GIN trigram indexes exist only on `name` and `name_en` (migration 20261223032332), so the OR with unindexed columns forces a sequential scan. Fine at 24 products, **[estimate]** 20-80 ms CPU at 5,000 products, a CPU-DoS target at 50,000.
  - Bought-together (bought-together.service.ts:25-37): self-join of `order_items` on `order_id` for one product (index on product_id and order_id exists), `LIMIT 20`, public, cached `max-age=60`: OK; becomes costly only with very popular products and millions of order lines.
  - Abandoned carts (admin only, up to 100 rows each running `cart.resolve`): N+1 (abandoned-carts.service.ts:47-62). Admin only, low risk.
  - Dashboard aggregates (dashboard.service.ts:50-154, raw SQL on orders): indexes on `(status,createdAt)`, `(paymentStatus,createdAt)`, `createdAt` exist; uncached, admin only.
  - Guest cart creation: one INSERT per cookie-less add (cart.service.ts:179).
- **Cache**: Next Cache Components with `cacheLife("hours")` for products/categories/brands/home content and `"minutes"` for reviews/search (src/lib/api/catalog.ts:105-229) plus on-demand revalidation. API public GETs send `public, max-age=60, stale-while-revalidate=300` (catalog.controller.ts:9). Cart/orders/payments send `no-store`. Whether the **HTML** of home/product is cacheable by Cloudflare was not verified (needs a local web build; do it in the first real test).
- **Image optimiser**: `/_next/image` uses sharp in the single web process; remote sources limited to cdn.dummyjson.com and images.pexels.com. Widths are a fixed list, so variants are bounded, but the cache lives in `.next/cache` inside the container (lost on recreate) and each cold image costs CPU plus a fetch from Pexels. Cloudflare rule 11A fixes most of it.
- **Email**: sent inline inside the request (mail.service.ts:41-80), no queue, no retry worker (FAILED rows stay FAILED). Today `MAIL_TRANSPORT=outbox` (nothing leaves) and the SMTP transport is a stub (mail.transport.ts:46); when real SMTP is added, a slow provider will hold requests: add a queue first.
- **Housekeeping**: nothing purges expired idempotency keys (`purgeExpired` exists, idempotency.service.ts:150, never called), expired guest carts, sessions, or email outbox rows. Tables grow forever; with cart flooding this fills the 20 GB disk eventually.
- **Degradation**: the Next proxy slug check fails open; catalogue server reads time out at 15 s; no circuit breaker, no static fallback page when the API is down (pages render at request time), no `stale-if-error` configured.

## 5. Docker, backup, monitoring
- Limits: api 768 MB and web 768 MB (compose.yml:163,188). **No `cpus` limit anywhere; db and redis have no memory limit** (Redis data capped by maxmemory 128mb). A runaway container can starve the Windows desktop and QA.
- Restart: `unless-stopped` for api, web, cloudflared, db, redis. OOM kill = restart = a few seconds of 502 from Cloudflare.
- Healthchecks: db (pg_isready), redis (ping), api and web (Dockerfile `HEALTHCHECK`, 30 s). cloudflared has none. Docker does not restart on "unhealthy". api depends on healthy redis; web waits for healthy api, but a later api restart does not restart web.
- Logs: json-file 10 MB x 5 for api/web/cloudflared, 10 MB x 3 for db; **redis has no log options** (default unbounded json-file). Pino logs every request at info -> under flood the rotation (50 MB) churns fast and hides evidence **[estimate]**.
- Backup: `backup.ps1` = manual `pg_dump` into `deploy/local-tunnel/backups` on the same disk; retention 14 days / min 7; **no schedule, no offsite**, uploads volume copied by hand (DEPLOY_LOCAL_TUNNEL.md:141). `BACKUP_UPLOAD_CMD` hook exists but is unset. A disk failure or ransomware on the PC loses both site and backups.
- Monitoring: `deploy/monitoring/*.example.yml` are examples only; no Prometheus/uptime/alert running; no metrics endpoint.

## 6. Capacity estimate (all **[estimate]** unless marked; reasoning stated)
Assumptions: i5-12400, containers as configured, Redis on, Cloudflare in front, 1.2 MB page weight mostly cached at the edge only if rules 11A are on.

| Path | Sustainable rate | Reasoning |
|---|---|---|
| Static assets, `/media`, images with Cloudflare cache | effectively unlimited for the PC | served by Cloudflare edge |
| Home / category / product HTML that is a prerendered/cached shell | 800-2,000 req/s per Next process | one Node thread serving cached RSC output |
| Same pages when dynamic holes render (cart count, session) | 100-300 req/s | SSR + one API call each |
| API `GET /products/:slug`, categories (3 Prisma queries) | 600-1,200 req/s | single thread, pool of 10 |
| API search (ILIKE) | 100-250 req/s at 24 products, 20-60 req/s at 5,000 | sequential scan, CPU-bound |
| Add to cart (writes) | 150-400 req/s [smoke: 21 ms p95 at 2.6/s, **measured**, not a ceiling] | 2-4 queries |
| Checkout quote | 150-300 req/s | 5-8 queries |
| Place order (transaction, stock lock) | 30-80 orders/s | row locks, idempotency table |
| Login (argon2id 19 MiB, libuv threadpool of 4) | 60-150 logins/s | hashing blocks the 4 pool threads and slows other I/O during a login flood |

**Will 1,000 visitors crash it?** 1,000 people arriving within a minute is about 17 page views/s, about 100-250 total requests/s counting API and assets. That is inside the estimate **if static assets are cached by Cloudflare**. Without cache rules the home uplink is the first limit: home HTML is about 48 KB gzipped (PERFORMANCE_REPORT.md, measured by A07) plus roughly 0.4-0.5 MB of JS/CSS/images per first visit, so 17 visits/s x 0.5 MB = 70 Mbps **[estimate]**, more than a typical home upload line. With rule 11A the origin sends mostly HTML, about 1-8 Mbps. "1,000 simultaneous requests in one second" (a spike) would queue on one Next thread: p95 several seconds, some 502/504 from Cloudflare after its 100 s limit is not expected; OOM of the 768 MB web container is the real crash risk (about 1,000 in-flight SSR renders held in memory) **[estimate, to prove with the spike test]**.

Where it breaks first, in order: (1) PC/ISP/power (SPOF), (2) home upload bandwidth if not cached, (3) web container 768 MB / single Next thread, (4) DB pool of 10 with no timeout plus unindexed search, (5) argon2 on the libuv pool during a login flood, (6) disk growth from carts/logs.

## 7. Top risks ranked
1. Single home PC + manual start, no autostart/UPS/backup offsite (compose.yml restart policy; DEPLOY_LOCAL_TUNNEL.md:141).
2. No confirmed Cloudflare caching/WAF/rate rules; static assets and `/media` would hit the PC and the uplink (section 2).
3. Credential stuffing unlimited per IP (auth.controller.ts:41, key = IP+email; measured).
4. `POST /orders`, `/cart/coupon`, cookie-less `/cart/items` only on the 120/min default; cart rows created per call (cart.service.ts:179).
5. Web container 768 MB, single Next process (compose.yml:188); OOM under spike.
6. DB pool default 10, no timeouts, search ILIKE OR sequential scan (prisma.service.ts:9, products.service.ts:41-52).
7. Redis down = +1 s per request and per-process counters (redis.service.ts:18-20, throttler-storage.ts:40-50).
8. No purge of idempotency keys, guest carts, sessions, outbox: disk growth (idempotency.service.ts:150).
9. IPv6 /64 rotation bypass and CGNAT shared bucket (common/throttle.ts:55-57).
10. No uptime monitoring, no alert, backups manual; no HSTS from origin (next.config.ts:62).

## 8. Recommended fixes (not applied: audit only)
Code: per-IP login bucket; `POST /orders` and coupon limits; IPv6 /64 tracker; pool options (`max: 20`, `connectionTimeoutMillis: 5000`, `statement_timeout` 10 s via role); `Cache-Control` already right; scheduled purge job; log at `warn` for 2xx GETs; mail queue before SMTP. Ops: Windows scheduled task at logon for `start.ps1` plus automatic backup with offsite copy, `cpus` and memory limits for db/redis, redis log rotation, Windows power plan "never sleep", UPS, uptime monitor, Turnstile on checkout/login/register.

## 9. Load tests
`loadtest/kb-load.mjs` and `loadtest/README.md`. Smoke run 2026-12-24 [measured]: API only, 20 VUs, 30 s, 1,152 requests, 0 errors, p95 <= 43 ms (login), search p95 12 ms. Abuse run [measured]: login brute force limited (5 x 401 then 429), track-order limited at 10, cart flood limited at 120, stuffing not limited (finding). The big scenarios were **not** run, as instructed.

## 10. Capacity round (2026-12-24, capacity engineer): what changed and what is still open
Measured numbers: engineering/LOAD_TEST_REPORT.md "Round 2". PC reality: 15.8 GB RAM but only 1.1 to 1.6 GB free (Docker VM, browsers, IDE), 12 threads.
| Finding of section 4/7 | Change | Result |
|---|---|---|
| One Next process, 1.1 GB, one core (risk 5) | `scripts/web-cluster.mjs` is the web container entrypoint: N workers behind web:3000 (default 2, 384 MB heap each, sized from the cgroup limit), restart with backoff, kills a hung worker, graceful stop. Compose: `WEB_WORKERS`, `WEB_WORKER_HEAP_MB`, `stop_grace_period` | no restarts in 25 min of load; 2 workers peak about 300 MB each; set `WEB_WORKERS=1` if Windows swaps |
| Every anonymous page rendered per request, `private, no-store` | public pages `public, s-maxage=120, stale-while-revalidate=600` (next.config `headers()`, src/lib/edge-cache.ts); private pages and cookie holders `private, no-store`; in-process micro-cache with stale-while-revalidate (scripts/web-microcache.cjs) | home p95 5.2 s to 0.02 s at 500 users; proof: loadtest/cache-safety.mjs, 340 checks |
| Next labelled static private shells `s-maxage=3600` (found by the safety test) | explicit private rules for account, cart, checkout, login, register, track, wishlist, search, admin, password flows | fixed, tested |
| Category list shed 8 % at 200 users | PublicCacheService (TTL 15 to 60 s, single flight, bounded, dropped after every successful admin write and on revalidation notify); shed only cache MISSES; `facets=false` from the storefront | 0 shed in ramps; API product p95 8 to 35 ms |
| Search seq scan (risk 6) | `textMatch` as UNION ALL of indexed branches, `kb_tags_text()` trigram index, 2 partial indexes (migration 20261224160000). EXPLAIN on 25,000 products: all branches use Bitmap Index Scan (name, sku, tags); 12 to 14 ms vs 78 ms before; default-sort page Index Only Scan 0.03 ms. Parallel workers made it 3 to 6 times slower, so `DB_MAX_PARALLEL_WORKERS_PER_GATHER=0` per connection | done |
| Pool 20 / queue 40 | pool 30 (Postgres allows 100, about 10 kept for migrate, backup, admin), queue 120; DB overload errors answered 503 + Retry-After | spike: 0 errors |
| API default cache header | every API response `no-store` unless the handler sets a public header | tested |
| Dev Postgres Asia/Dhaka | `timezone=UTC` on every start; `npm run db:dev:check-tz` | OK |
Still open: single PC (power, ISP), the PC's real free RAM, login floods use argon2 on the libuv pool, Cloudflare rules must be set by the owner (checklist 11b, 11c), cached pages can be up to 2 min (12 min worst case) old at the edge after an admin edit (purge button), `/_next/image` is still computed on the PC unless Cloudflare caches it, the API cache is per process (one API container only), next-prefetch (RSC) requests are not cached.
