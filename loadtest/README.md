# KroyBela load and abuse tests

One dependency-free driver: `kb-load.mjs` (Node 18+, built-in `fetch`). No k6/autocannon is installed in this repo, so none is used.

## Hard rules (the script enforces most of them)
- Only against a **local snapshot stack that you started yourself**, on your own ports, with a throwaway database (`kb_test_cap_*`).
- The script refuses: any host except 127.0.0.1 / localhost / ::1; ports 3000, 3390, 4000 (live), 3209, 4109 (QA), 54329, 6379; and it needs `KB_LOADTEST_ALLOW=1`.
- Never run it against https://kroybela.dpdns.org, the `kroybela-live-*` containers or anything on the Internet.
- Do not run the big scenarios while QA or builds are running on the same PC: the numbers are meaningless and QA gets disturbed.

## Build the snapshot stack (PowerShell/Git Bash, adapt the ports)
1. Copy `backend/` (without `node_modules`, `dist`, `.env`) and `src/data/` to a scratch folder; junction `node_modules` back to the repo's.
2. `node scripts/db-create.mjs kb_test_cap_1`, then `npx prisma migrate deploy`, `npm run db:seed`, `NODE_ENV=development npm run db:seed:dev` (use a random `SEED_DEV_PASSWORD`/`SEED_STAFF_PASSWORD`).
3. `npx tsc -p tsconfig.build.json` (tsx does NOT work: no decorator metadata). The tree uses `@/` imports, so start with a tiny preload that maps `@/` to `dist/` (see `-r alias.cjs`).
4. Start the API: `NODE_ENV=development PORT=4150 TRUST_PROXY=1 THROTTLE_*=defaults node -r ./alias.cjs dist/main.js`. Keep the real limits ON (that is what is being tested). `TRUST_PROXY=1` lets each virtual user carry its own `X-Forwarded-For`, like 1000 separate visitors behind Cloudflare.
5. For page scenarios also build and start the web app on your own port (`API_INTERNAL_URL=http://127.0.0.1:4150 NEXT_PUBLIC_APP_MODE=production next build`, `next start -p 3250`) and set `KB_WEB_URL`. Production-like runs should use Redis on your own port (not kb-redis on 6379) and the same Docker limits as `deploy/local-tunnel/compose.yml` (768 MB per service, no CPU cap) so the numbers mean something.

## Run
```powershell
$env:KB_LOADTEST_ALLOW="1"; $env:KB_API_URL="http://127.0.0.1:4150"; $env:KB_WEB_URL="http://127.0.0.1:3250"
$env:KB_LOGIN_EMAIL="customer@example.test"; $env:KB_LOGIN_PASSWORD="<SEED_DEV_PASSWORD>"
$env:KB_WATCH_PIDS="<api pid>,<web pid>"; $env:KB_OUT="loadtest\out-ramp100.json"
node loadtest\kb-load.mjs smoke  --vus 20 --seconds 30        # proves the script works (done 2026-12-24 on the API only)
node loadtest\kb-load.mjs ramp   --peak 100  --minutes 5
node loadtest\kb-load.mjs ramp   --peak 500  --minutes 5
node loadtest\kb-load.mjs ramp   --peak 1000 --minutes 5
node loadtest\kb-load.mjs spike  --peak 1000 --rampSec 10 --holdSec 60
node loadtest\kb-load.mjs soak   --vus 200 --minutes 15
node loadtest\kb-load.mjs abuse-all                            # login brute force, credential stuffing, track-order enumeration, cart flooding
```
Journey per VU: home (web) -> category (web + API list) -> product (web + API) -> search -> 25 % add to cart + checkout quote -> 3 % login. `KB_THINK_MS` (default 1500) is the mean pause; use `KB_THINK_MS=0` for a pure throughput ceiling (that is NOT "1000 visitors", it is far harsher).
"1000 concurrent users" with 1.5 s think time is roughly 1000 / (steps x (1.5 s + latency)) = 400-600 requests/s. 1000 real people reading pages (5-10 s per page) is nearer 100-200 requests/s.

## Pass criteria
| Metric | Pass |
|---|---|
| 5xx + network errors (non-abuse scenarios) | < 1 % of requests, and 0 process restarts (`docker ps` uptime unchanged) |
| p95 latency (ramp 100/500, soak) | web home <= 800 ms, category/product <= 1200 ms, API product <= 600 ms, search <= 1000 ms, add-to-cart <= 800 ms, quote <= 1000 ms, login <= 1500 ms |
| p95 during the spike | <= 5 s, error rate < 5 % during the first 30 s, back under the normal p95 within 60 s after the spike |
| Memory growth (soak 15 min at 200) | working set of API and web grows < 50 % between minute 1 and minute 15 (leak check); never within 10 % of the 768 MB container limit |
| Abuse scenarios | each limited path returns 429 (not 200/401/404 forever) and never 5xx / network error; the API stays healthy (`/health/ready` 200) afterwards |
| Load generator health | event-loop lag p99 < 200 ms (otherwise the generator is the bottleneck: lower VUs or use a second PC) |
Exit code 0 = all met, 1 = failed, 2 = refused. The JSON report (`KB_OUT`) holds per-step p50/p95/p99, 10-second timeline and memory samples.

## Known result of the first smoke (2026-12-24, API only, dev tsc build, 20 VUs, 30 s, 500 ms think)
1152 requests, 0 errors, p95 <= 43 ms. `abuse-all`: login brute force 5x401 then 35x429; track-order 10x404 then 20x429; cart flood 120x200 then 280x429; **credential stuffing from one IP over 60 different emails: 60x401, never 429** (real gap, see engineering/CAPACITY_AND_DDOS_AUDIT.md risk 3).

## Added 2026-12-24 (capacity round)
- `cache-safety.mjs`: logs in as a seeded customer, then asserts that public pages are public + s-maxage without cookies/personal data and byte-identical for logged-in users, that every private page and API route is no-store, and that cookie holders never get `public`. Same guards as kb-load.mjs.
- `edge-cache-proxy.mjs`: a local EMULATION of a CDN edge cache (not Cloudflare) to run the web scenarios "through a cache": `node loadtest/edge-cache-proxy.mjs --listen 3270 --origin http://127.0.0.1:3260`, then `KB_WEB_URL=http://127.0.0.1:3270` (add that origin to the API's WEB_ORIGIN).
- kb-load.mjs now counts every 503 and fails the run if one has no Retry-After.
