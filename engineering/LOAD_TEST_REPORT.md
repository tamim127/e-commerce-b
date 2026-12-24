# Load and abuse test report (Agent 09, 2026-12-24)

## Setup (what was measured)
- Host: Windows 11 desktop, 12 logical cores, 15.8 GB RAM of which only 1.0 to 2.2 GB were free during the runs (Docker/WSL, browser, IDE resident). The load generator (Node, 1000 VUs, loop lag p99 35 to 55 ms, so not the bottleneck) ran on the same PC, so absolute numbers are pessimistic. CPU utilisation was not sampled.
- Stack: snapshot of the tree, API `NODE_ENV=production` (`APP_URL=https://example.test`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`), Redis DB 13, Postgres 127.0.0.1:54329 database `kb_test_load_1` (seed + seed-dev, 24 products, 11 categories), web = `next start` production build on its own port. No Docker memory limits (the live containers have 768 MB each).
- Driver: `loadtest/kb-load.mjs`, journey home -> category -> product -> search -> 25 % cart + quote -> 3 % login, think time 1.5 s, one fake client IP per VU (`X-Forwarded-For`).
- Capacity runs: throttles set to 100,000,000 through the documented `THROTTLE_*`, `TRACK_ORDER_LIMIT`, `AUTH_*` variables (production still requires `THROTTLE_ENABLED=true`).
- Shortened versus the plan: ramps 100/500/1000 of 102 s each (5 min in total), spike 10 s to 1000 then 45 s hold, soak 5 min at 200.

## Capacity (throttling raised)
| Run | Requests | RPS | 5xx + net errors | web home p50/p95/p99 ms | web category p95 ms | API product p50/p95/p99 ms | API RSS MB | Web RSS MB |
|---|---|---|---|---|---|---|---|---|
| Ramp 100 | 8,862 | 87 | 0 (0.00 %) | 20 / 123 / 816 | 294 | 6 / 16 / 32 | 188 to 401 | 331 to 538 |
| Ramp 500 | 15,156 | 149 | 235 (1.55 %) | 1007 / 5205 / 7953 | 19,585 | 33 / 163 / 278 | 373 to 410 | 526 to 732 |
| Ramp 1000 | 12,916 | 127 | 729 (5.64 %) | 4029 / 8858 / 11,121 | 25,961 | 67 / 220 / 314 | 316 to 392 | 688 to 1022 |
| Spike 0 to 1000 in 10 s (65 s) | 12,660 | 195 | 3,722 (29.4 %; 3,670 of them are web timeouts at the generator's 30 s limit or API 5xx) | 7261 / 16,009 / 17,829 | 26,829 | 73 / 220 / 286 | 403 to 448 | 909 to 1118 |
| Soak 200 (300 s) | 47,412 | 158 | 768 (1.62 %) | 310 / 1490 / 2787 | 3493 | 14 / 52 / 91 | 346 to 456 | 901 peak 1006, end 677 |

- API 5xx are the load shedding: the API logged "database pool queue too deep: shedding requests with 503" (27 log lines, rate-limited logging); only 200/404 appear in completed-request logs, so there were no unhandled 500s. The driver counts 5xx by class, so the `Retry-After` header was not asserted per response in this run (it is covered by hardening unit tests).
- API step p95 stayed under 400 ms even at 1000 users; the web SSR pages are what saturates (single Node process).
- Memory: no leak signal in the soak (web fell from 1006 to 677 MB, API 346 to 456 MB over 5 min). The web working set exceeded 768 MB from 500 users on.
- Crashes/restarts: none. API pid and web pid were unchanged from start to end of the series.
- Pass criteria of `loadtest/README.md`: ramp 100 PASS on errors and latency (the script's memory check flagged warm-up growth, 188 to 401 MB, within the first minute); ramp 500, 1000, spike and soak FAIL on error rate (>1 %) and web page p95.
- Estimated, not measured: 1000 real visitors reading pages for 5 to 10 s per page produce about 100 to 200 requests/s (README estimate), close to the soak-200 level here (158 rps, 1.6 % shed). With Cloudflare caching the HTML of home/category/product pages most of that never reaches the origin. Not measured: Cloudflare, Docker memory limits, a second PC as generator.

## Abuse (real limits ON, Redis DB 13, TRUST_PROXY=1): PASS, API healthy afterwards (`/health/ready` 200)
| Scenario | Responses |
|---|---|
| Login brute force, same IP + email, 40 wrong passwords | 5x401, 35x429 |
| Credential stuffing, one IP, 60 emails | 25x401 (30 failures per IP incl. the previous scenario), then 35x429 |
| Track-order enumeration, 30 requests | 10x404, 20x429 |
| Cart flood, 400 cookie-less adds from one IP, 50 parallel | 60x200, 340x429 |
| Cart quantity spam on one cart, x200 | 200x429 |
| Order spam (probe script, one IP) | 10x201, then 429; per-phone open cap 3 then 429 `ORDER_LIMIT_REACHED` |
No 5xx and no network errors in any abuse scenario. A first attempt without `KB_WEB_URL` got 403 on every POST (the CSRF origin rule): set `KB_WEB_URL` (only used as the Origin header) for abuse runs.

Raw JSON reports (per-step p50/p95/p99, timeline, memory samples) were kept in the agent scratchpad, not in the repo. Reproduce with `loadtest/kb-load.mjs` and `loadtest/probe-hardening.mjs`.

## Round 2: after the capacity work (capacity engineer, 2026-12-24)
Same driver, same PC (12 threads, 15.8 GB, 1.1 to 1.6 GB free during the runs, generator on the same PC), own snapshot stack: API + Postgres DB `kb_test_cap2_load` + Redis DB 13, web = production standalone build (built with a dead API, like Docker) behind `scripts/web-cluster.mjs` with **2 workers x 384 MB heap**, API pool 30 / queue 120. Throttles raised for capacity runs, real limits for abuse. Ramps are 102 s each. Shortened by owner request after the first series: soak and the second edge run were run once, abuse once.

### (a) Origin only (worst case: Cloudflare absent or missing)
| Run | Requests (rps) | 5xx + net errors | web home p50/p95 ms | web category p95 | web product p95 | API product p95 | Peak RSS MB (workers / API) |
|---|---|---|---|---|---|---|---|
| Ramp 100 | 9,165 (90) | 0 | 3 / 10 | 15 | 14 | 5 | 286, 335 / see API |
| Ramp 500 | 46,117 (452) | 0 (0.00 %) | 5 / 19 | 16 | 13 | 8 | 302, 307 / 451 |
| Ramp 1000 | 89,249 (875) | 0 (0.00 %) | 14 / 229 | 122 | 96 | 35 | 300, 300 / 462 |
| Spike 0 to 1000 in 10 s | 68,644 (1056) | 0 | 84 / 325 | 165 | 129 | 47 | 297, 299 / 470 |
| Soak 200, 300 s | 71,634 (239) | 0 | 4 / 17 | 16 | 12 | 8 | 305, 303 / 459 |
Before (round 1): ramp 500 1.55 % errors, home p95 5.2 s, category p95 19.6 s; ramp 1000 5.64 %, home p95 8.9 s; spike 29.4 %; soak 1.62 %. Worker restarts: 0 (launcher log), API pid unchanged. 503 responses seen: 0 in these runs (every 503 the generator sees is now checked for `Retry-After`; an earlier 1000-user run with pool 20 / queue 40 shed 0.3 % of cart writes, all with `Retry-After: 3`; a forced-overload test with pool 1 returned 503 + `Retry-After: 5` on cached-miss and uncached routes).
All round-1 pass criteria are met in (a) at 100, 500, 1000, spike and soak (the script's "working set grew > 50 %" check only flags warm-up growth in the first minute).

### (b) Through a local edge-cache EMULATION (`loadtest/edge-cache-proxy.mjs`, NOT Cloudflare)
Honours `s-maxage`, bypasses on `kb_session`/`kb_cart` cookies like the checklist rule. Single-threaded Node on the same PC, so it is a pessimistic proxy.
| Run | Requests (rps) | errors | web home p50/p95 ms | web category p95 | web product p95 | edge counters |
|---|---|---|---|---|---|---|
| Ramp 500 | 36,901 (362) | 0 | 40 / 1433 | 4447 | 1172 | see below |
| Ramp 1000 | 69,268 (679) | 42 (0.06 %, cart writes 503 + Retry-After 3) | 315 / 3122 | 1517 | 1246 | hit 76,575, bypass 34,178 (cookie holders), origin requests 34,322 |
Reading: with the real journey, about a third of virtual users hold a `kb_cart` cookie after their first add-to-cart, so the rule correctly sends them to the origin (which answers them from its own micro-cache). The extra latency in (b) is the single-threaded emulator carrying all 800 rps plus the generator, not the origin: origin-only (a) is faster. Error criterion (< 1 %) passes in (b); the 1.5 s web p95 criterion passes at 500 for product only and fails for home/category in this emulation, so (b) says nothing against Cloudflare, it only shows that cookie holders are never cached. Real Cloudflare terminates thousands of connections in parallel.

### Abuse (real limits ON): PASS
Login brute force 5x401 then 35x429; stuffing 25x401 then 35x429; track-order 10x404 then 20x429; cart flood 60x200, 340x429; quantity spam 200x429. No 5xx, 0 unexplained 503.
