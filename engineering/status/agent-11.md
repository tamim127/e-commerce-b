# Agent 11 status (Deployment & CI/CD) - running log / resume point

## Current state (2026-12-23 10:30 UTC): LIVE, running on the owner's PC
- Public URL (quick tunnel, changes on every tunnel restart): stored in `deploy/local-tunnel/.env.live.url`
  (at go-live: https://trek-announcements-immigrants-holders.trycloudflare.com).
- Compose project `kroybela-live`. Containers (left RUNNING on TL instruction): `kroybela-live-cloudflared-1`,
  `kroybela-live-web-1` (127.0.0.1:3390 only), `kroybela-live-api-1`, `kroybela-live-db-1`, `kroybela-live-redis-1`.
  One-off (exited 0): `kroybela-live-migrate-1`, `kroybela-live-bootstrap-1`. No host processes left running.
- Volumes: `kroybela-live_pgdata`, `kroybela-live_uploads`. Untouched: `kroybela_pgdata`, `kroybela_uploads`, TL's
  embedded PG 54329, `kb-redis` 6379, ports 3000/3209/4109/5432.
- Images (local, never pushed): `kroybela-live-web:local`, `kroybela-live-api:local`, `kroybela-live-migrate:local`,
  `cloudflare/cloudflared:latest` (= 2026.12.2, sha256:1984c699f48667554b8249e4f4953bf3d217ec20a9f6974a3770fb79712087e4;
  pulled after owner go-ahead relayed by TL).
- Stop: `powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\stop.ps1` (or `-TunnelOnly`).

## Files
- `deploy/local-tunnel/compose.yml`, `new-env.ps1`, `start.ps1`, `stop.ps1`, `backup.ps1`, `smoke.sh`.
- `engineering/DEPLOY_LOCAL_TUNNEL.md` (owner runbook). Edits in others' files logged in SHARED_EDITS (.gitignore,
  .dockerignore, DEPLOYMENT_GUIDE, AGENT_OWNERSHIP).
- Secrets: `deploy/local-tunnel/.env.live` (gitignored, owner-only ACL). Never printed.

## Design notes
- Start order: cloudflared first -> URL from its log (last match) -> `.env.live.url` -> `compose up -d`; API env
  (WEB_ORIGIN, APP_URL, PAYMENT_CALLBACK_BASE_URL) changes only when the URL changes, so only `api` is recreated.
- `NEXT_PUBLIC_SITE_URL` baked once as http://127.0.0.1:3390 (metadata only: canonical/OG, sitemap, robots); no
  rebuild per URL. Rebuild with BUILD_SITE_URL once a stable domain exists.
- Bootstrap (migrate image): `db:seed` + `create-admin.ts` (ADMIN_*; existing admin keeps its password) + seed-dev
  ONCE when SEED_DEMO_CATALOGUE=true and admin@example.test does not exist (`force` re-runs). seed-dev runs with
  NODE_ENV=development in that one-off container only; API is NODE_ENV=production.
- start.ps1 gotcha fixed: an advanced PS function bound `-d` to `-Debug` -> compose ran attached; helper now uses $args.
- Web build fix: `.dockerignore` excludes `**/*.test.ts(x)`/`*.spec.ts(x)` (jest-dom types live in excluded tests/).

## Verification (evidence)
- Local mode (`start.ps1 -Local`, no tunnel): `smoke.sh http://127.0.0.1:3390` all PASS (home, products API, product
  page, /admin/login, cart, quote, guest COD order KB-261223-SK6Z75 CONFIRMED, order read with X-Order-Token, success
  page, foreign Origin 403). `/health/ready`: database up, redis up. Admin login 200 (roles admin+customer),
  `/admin/orders` 200. Payment methods: only COD enabled (sandbox not listed, SSLCommerz NOT_CONFIGURED). Env in api:
  NODE_ENV=production, REDIS_URL set, PAYMENT_SANDBOX_ENABLED=false, MAIL_TRANSPORT=outbox, TRUST_PROXY=1,
  SWAGGER_ENABLED=false. Outbox row `order-confirmation` written (not sent). backup.ps1 OK (45 tables). stop.ps1 OK,
  volumes kept.
- Public (tunnel): `smoke.sh <public URL>` all PASS (guest COD order KB-261223-8PJM6F, customer smoke-*@example.test).
  Session cookie `HttpOnly; Secure; SameSite=Lax`. API WEB_ORIGIN/APP_URL = public URL.
- D14 through the tunnel: admin login with forged `X-Forwarded-For: 203.0.113.77` -> session IP = PC's real public
  IP (compared, not logged). 7 wrong logins each with a different forged XFF: 401 x5, 429 x2. => TRUST_PROXY=1.

## Accounts in kroybela-live
- `owner@example.test` (admin+customer; ADMIN_PASSWORD).
- seed-dev: `admin@example.test` (admin), `catalog-manager@example.test`, `order-manager@example.test`,
  `support@example.test` (SEED_STAFF_PASSWORD, one shared value), `customer@example.test` (SEED_DEV_PASSWORD).
  All passwords random from `.env.live`.

## Open / notes for TL
- Visitors: registration logs in immediately; verification mail is stored, never sent; nothing requires verification
  (only effect: guest orders are not attached to an unverified account). Forgot-password cannot complete (no mail).
- Test orders KB-261223-SK6Z75 and KB-261223-8PJM6F exist in the live DB: cancel in admin if unwanted.
- Possible later: `-PublicUrl` switch for a named tunnel; pin cloudflared tag; Task Scheduler auto-start (documented).

## 2026-12-23 10:40 UTC: SSLCommerz SANDBOX enabled on kroybela-live (owner decision "Yes, enable sandbox")
- New `deploy/local-tunnel/sslcommerz-env.ps1`: copies SSLCOMMERZ_STORE_ID/PASSWORD from backend/.env into .env.live
  (Node loadEnvFile, double-quoted, never printed, refuses SSLCOMMERZ_SANDBOX=false; `-Remove` to undo).
- `compose.yml` api: SSLCOMMERZ_STORE_ID/PASSWORD from .env.live; SSLCOMMERZ_SANDBOX="true" and
  SSLCOMMERZ_ALLOW_LIVE="false" HARD-CODED (live impossible). PAYMENT_CALLBACK_BASE_URL = PUBLIC_URL (start.ps1, unchanged;
  start.ps1 never touches the SSLCommerz keys).
- Applied with `compose up -d --no-deps --no-build api` (api only; tunnel untouched, URL unchanged). Note: the first
  attempt of the copy script failed (.js treated as ESM because of a package.json in the user profile; fixed to .cjs),
  so the api was recreated once without credentials, then again with them.
- `GET /api/v1/payments/methods`: cod enabled; sslcommerz enabled; bkash, nagad, card (STRIPE) disabled NOT_CONFIGURED
  (unchanged; routing them to SSLCommerz is still the owner's decision).
- Sandbox payments (browser, storefront checkout, sandbox.sslcommerz.com > Mobile Banking > bKash test page, its own
  Success/Failed buttons; no card/OTP typed):
  - KB-261223-H6Y2PB (sslcz-ok-1@example.test, started on http://127.0.0.1:3390): Success -> return/success 303 ->
    status_fetch (validation API) -> order CONFIRMED, payment PAID. Success page on the public URL said "order not
    found" because the guest token lives on the 127.0.0.1 origin (expected; documented: shoppers use the public URL).
  - KB-261223-CZQ2SS (sslcz-fail-1@example.test, public URL): Failed -> return/fail 303 -> order PENDING_PAYMENT,
    payment FAILED, not paid; result page shows the order with "পেমেন্ট ব্যর্থ হয়েছে".
- DEFECT for A05: both real sandbox IPNs reached the API through the tunnel and were rejected 400 "verify_sign mismatch"
  (`backend/src/modules/payments/providers/sslcommerz.provider.ts` line 285, check in `checkVerifySign` lines 79-92).
  A self-signed probe IPN (same scheme, fake tran_id KB-000000-PROBE0-A1, posted through the Next rewrite from inside
  the api container) passed the signature check (200, event ipn.failed / PAYMENT_NOT_FOUND), so the body survives the
  proxy and the mismatch is between our scheme and what the sandbox signs. Cannot diagnose further: rejected events store
  only {reason, size} (`backend/src/modules/payments/payments.service.ts` line 261). Impact: payments are still
  confirmed by the return route / status polling (server-validated); a shopper who never returns stays pending until
  polled or reconciled (`POST /admin/payments/:id/reconcile`, no admin UI button).
- UX note for A08: the success page heading reads "order received" (আপনার অর্ডার গ্রহণ করা হয়েছে) even when payment failed.
- Test data to clean up in admin: KB-261223-H6Y2PB (paid sandbox), KB-261223-CZQ2SS (failed), plus earlier COD smoke
  orders KB-261223-SK6Z75, KB-261223-8PJM6F.

## 2026-12-23 11:00 UTC: redeploy from the working tree (TL request)
- Rebuilt kroybela-live-migrate/api/web images (exit 0); migrate run (exit 0, no pending error); recreated api and web
  only (`up -d --no-deps --no-build`), both healthy. Quick tunnel NOT restarted (URL unchanged).
- Ships: A05 IPN verify_sign fix + sandbox CSP (FS-005), A01 FS-003 keep-alive (HTTP_KEEP_ALIVE_TIMEOUT_MS /
  HTTP_HEADERS_TIMEOUT_MS defaults 65000/66000, not set in compose) + D15, A08 FS-004/006/008 + success headings, A07
  FS-007, A06 reconcile/accept-risk buttons. INTERNAL_API_SECRET present on api AND web (same length 64).
- Public checks: / 200, /product/gf-gift-box 200, /api/v1/products 200, /admin/login 200, unknown page 404; enabled
  payment methods = cod, sslcommerz.
- IPN-only sandbox test: order KB-261223-4A3FVM (sslcz-ipn-1@example.test, public URL, bKash sandbox). The sandbox
  "Success" form was POSTed with fetch() from the sandbox page (its own form, status=success), so the returned
  auto-submit form to our return URL was NEVER executed (no browser return). Result: IPN arrived 11:01:10 through the
  tunnel and was REJECTED again: "verify_sign mismatch; verify_key=[amount,bank_tran_id,base_fair,card_brand,
  card_issuer,card_issuer_country,card_issuer_country_code,card_no,card_sub_brand,card_type,currency,currency_amount,
  currency_rate,currency_type,error,risk_level,risk_title,status,store_amount,store_id,tran_date,tran_id,val_id,value_a,
  value_b,value_c,value_d]; missing=[tran_date]; unsigned=[verify_sign_sha2]". Order stays PENDING_PAYMENT, payment
  PENDING, not paid (safe). Back to A05. The order can be settled with the admin reconcile button.

## 2026-12-23 11:05 UTC: named tunnel prepared (owner token in .env.live as TUNNEL_TOKEN)
- TUNNEL_TOKEN checked without printing: 1 line, 184 chars, base64 JSON keys a,t,s.
- compose.yml: new service `cloudflared-named` (profile `named`, `tunnel --no-autoupdate run`, TUNNEL_TOKEN via
  environment only; cloudflared logs it as *****). Quick-tunnel service unchanged.
- start.ps1: named mode when TUNNEL_TOKEN is set; reads hostname/service from cloudflared's "Updated to new
  configuration" log; if the hostname resolves -> PUBLIC_URL=https://<host>, rebuild web once with BUILD_SITE_URL
  (marker .env.live.build, gitignored by .env.live*), stop quick tunnel. No hostname / not resolving -> warning with the
  exact dashboard steps and fallback to the quick tunnel. `-QuickTunnel` forces quick mode and stops the named one.
  stop.ps1 now covers both (`--profile named`).
- Result now: `kroybela-live-cloudflared-named-1` RUNNING, 4 connections registered, but NO remotely managed ingress
  (no "Updated to new configuration" line) and kroybela.dpdns.org (also www./shop.) does not resolve. start.ps1 ran
  and fell back to the quick tunnel; public URL unchanged:
  https://trek-announcements-immigrants-holders.trycloudflare.com (robots 200).
- Owner must add in Cloudflare: Zero Trust > Networks > Tunnels > (tunnel) > Public Hostname > Add: subdomain empty (or
  e.g. shop), domain kroybela.dpdns.org, Service type HTTP, URL web:3000 (NOT localhost:3000). Then rerun start.ps1.
  Pending after that: verification through the hostname + forged-XFF login check.

## 2026-12-23 11:12 UTC: SWITCHED to the named tunnel - LIVE at https://kroybela.dpdns.org
- Owner added Public Hostname kroybela.dpdns.org -> http://web:3000 (cloudflared ingress log confirms).
- start.ps1 fix: Test-Resolves asks 1.1.1.1 / 8.8.8.8 (Resolve-DnsName -DnsOnly) before the OS resolver (Windows had
  cached the earlier NXDOMAIN; `ipconfig /flushdns` needs admin, not run; the OS cache expired by itself).
- `start.ps1` (named mode): rebuilt ONLY kroybela-live-web:local with BUILD_SITE_URL=https://kroybela.dpdns.org
  (marker .env.live.build); api image NOT rebuilt (A05 mid-edit); api + web recreated (env); quick tunnel
  `kroybela-live-cloudflared-1` stopped (Exited 0, kept for -QuickTunnel fallback). .env.live.url PUBLIC_URL=https://kroybela.dpdns.org.
- Verified via https://kroybela.dpdns.org: smoke.sh all PASS (home, /api/v1/products, /product/gf-gift-box,
  /admin/login, cart, quote, guest COD KB-261223-S62RJE CONFIRMED, token read, success page, foreign Origin 403);
  unknown page 404; methods cod,sslcommerz; robots Sitemap + 49 sitemap <loc> + product canonical all on the new host;
  admin login POST 200 (Secure cookie), /admin/orders 200; forged XFF 203.0.113.88 ignored (session IP = real public
  IP); 7 wrong logins with rotating forged XFF -> 401x5, 429x2; another email from the same visitor 401 (own bucket).
- Running: kroybela-live-cloudflared-named-1, -web-1, -api-1, -db-1, -redis-1.
- Open: SSLCommerz IPN verify_sign (A05; api image to be rebuilt when A05 is done: `start.ps1 -Build` would rebuild
  all three images, or `compose build api migrate` + `up -d --no-deps api`).

## 2026-12-23 11:21 UTC: redeploy of commit 06842a4 (TL: "host the updated version")
- Working tree = 06842a4 except engineering/DEFECTS.md. Rebuilt migrate + api + web (BUILD_SITE_URL=https://kroybela.dpdns.org),
  migrate "No pending migrations", recreated api and web (healthy). Named tunnel untouched (URL unchanged).
- This PC's resolver intermittently fails for kroybela.dpdns.org (curl 000 "could not resolve"); verification used a
  scratchpad .curlrc `resolve kroybela.dpdns.org:443:104.21.41.196` (Cloudflare IP from 1.1.1.1). Site itself fine.
- Via https://kroybela.dpdns.org: / , /product/gf-gift-box, /api/v1/products, /admin/login 200; unknown 404; methods
  cod,sslcommerz; font: CSS chunk has 13 Hind Siliguri @font-face rules, 12 with font-display:swap (the 13th is Next's
  "Hind Siliguri Fallback" metric face, no display needed); woff2 files 200 font/woff2. smoke.sh all PASS, guest COD
  KB-261223-9B8BBQ CONFIRMED.
- IPN-only sandbox test (sandbox Success via fetch from the sandbox page, return form never executed):
  KB-261223-8JE6FJ (sslcz-ipn-2@example.test) -> CONFIRMED / PAID during the IPN request. The signature was STILL
  rejected (event `unverified`, verify_sign mismatch, signScheme empty); the SAFETY NET settled it (event
  `status_fetch`, 0.2 s later, from SSLCommerz's own validation answer). IPN HTTP response 400.
  Replay of payload.sandboxRawBody (1046 chars, stored unredacted) inside the api container with
  matchVerifySign(parseBody(raw), store password): false = no scheme matched. -> A05 (only the scheme result printed).

## 2026-12-23 11:25 UTC: demo photos on kroybela-live (owner "Use demo photos")
- Backup first: deploy/local-tunnel/backups/kroybela-20261223T112425Z-before-demo-photos.dump.
- One psql transaction (-1, ON_ERROR_STOP, aborts if any slug is missing) generated from backend/prisma/demo-photos.ts:
  for 14 slugs delete product_images rows and insert the listed URLs (alt = product name, position = list order).
  Nothing else touched (no seed-dev). product_images: 24 rows -> 40 (30 CDN + 10 placeholders); all 24 products have images.
- Web container egress to cdn.dummyjson.com: 200 image/webp. Web recreated (--force-recreate) to drop cached catalogue data.
- Verified via the hostname: /product/ban-cotton-panjabi 45 and / 99 `/_next/image?url=https%3A%2F%2Fcdn.dummyjson.com...`
  URLs; sampled ones 200 image/jpeg.
- Running: kroybela-live-cloudflared-named-1, -web-1, -api-1, -db-1, -redis-1 (quick tunnel stopped, kept as fallback).

## 2026-12-23 11:31 UTC: redeploy fee8090 + uncommitted A05 IPN fix (entry restored; the committed copy predates it)
- migrate + api + web rebuilt (web had predated fee8090's FS-008 cart fix); no pending migrations; api/web recreated.
- IPN-only sandbox test: KB-261223-3CGBTT -> IPN POST 200, event ipn.valid, signScheme "sha256+filled:tran_date",
  order CONFIRMED / payment PAID by the IPN alone. IPN issue closed on the live demo.

## 2026-12-23 15:20 UTC: deployed commit 74605a1 (owner: "only font and images")
- Clean tree at 74605a1 (fee8090 + Anek Bangla font + photos for all products/categories + Pexels in remotePatterns/CSP
  + IPN fix committed). The other agents' paused work is on wip/features-v2 and was NOT deployed.
- Backup: backups/kroybela-20261223T151248Z-before-74605a1.dump (45 tables).
- Rebuilt migrate + api + web (BUILD_SITE_URL=https://kroybela.dpdns.org); no pending migrations; api recreated.
  Photos applied in one psql -1 transaction generated from demo-photos.ts (aborts on an unknown slug):
  product_images replaced for all 24 products (60 rows, 0 /images/ placeholders); categories.image_url set for 16/16
  (0 placeholders). Nothing else touched. Web force-recreated (catalogue cache cleared). Named tunnel untouched.
- Via https://kroybela.dpdns.org: / (dummyjson 252 + pexels 328 /_next/image refs), /categories (pexels 176),
  /category/fashion (69), /product/ban-cotton-panjabi (67), /product/gf-gift-box (pexels 79),
  /product/gr-basmati-rice (31); placeholders (/images/products|categories) 0 on every page; samples 200 image/jpeg
  from both CDNs. Font: 4 Anek Bangla @font-face rules (3 with font-display:swap + the size-adjusted Fallback face),
  no Hind rules left; woff2 200 font/woff2. Payment methods cod,sslcommerz. Admin login POST 200. smoke.sh all PASS,
  guest COD KB-261223-CMR84X CONFIRMED.
- Running: kroybela-live-cloudflared-named-1, -web-1, -api-1, -db-1, -redis-1.
