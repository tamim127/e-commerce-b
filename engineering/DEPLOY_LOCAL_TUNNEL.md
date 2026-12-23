# Running the live demo on your own PC (Docker + Cloudflare Tunnel)

**Public address: https://kroybela.dpdns.org** (named Cloudflare Tunnel; see "Named tunnel" below).

**Deployed: commit `74605a1`** (feature/fullstack-foundation, clean working tree), 2026-12-23 15:20 UTC.
- Anek Bangla font.
- Photos for all 24 products and all 16 categories. They were applied to the live database images-only in one
  transaction (`product_images` + `categories.image_url`); a backup was taken first:
  `backups/kroybela-20261223T151248Z-before-74605a1.dump`.
- The SSLCommerz IPN fix is committed. It is verified live: IPN accepted, signScheme `sha256+filled:tran_date`.
- Earlier deploys: `fee8090` + uncommitted IPN fix (11:31 UTC), then `06842a4` (11:21 UTC, below).

Previous: commit `06842a4` (branch feature/fullstack-foundation), 2026-12-23 11:21 UTC.
- Images rebuilt: migrate, api, web (web with `NEXT_PUBLIC_SITE_URL=https://kroybela.dpdns.org`). No pending
  migrations.
- 11:25 UTC: demo photos applied to the live data with `product_images` only (see "Demo photos" below).

## Demo photos (owner: "Use demo photos", 2026-12-23)

- Since `74605a1`: all 24 products (60 photos from cdn.dummyjson.com and images.pexels.com) and all 16 categories have
  photos; no placeholders are left. Both CDNs are allowed in `next.config.ts` (remotePatterns + CSP img-src). The
  first pass (11:25 UTC) covered 14 products.
- Applied to the live database without re-running the demo seed. One transaction replaced only those products'
  `product_images` rows (alt = product name, list order). Prices, stock and accounts were not touched.
- A backup was taken first: `backups/kroybela-20261223T112425Z-before-demo-photos.dump`.
- The web container fetches the CDN through Next's image optimizer (`/_next/image?url=https%3A%2F%2Fcdn.dummyjson.com...`,
  allowed by `images.remotePatterns`). Visitors' browsers only talk to our own site.
- Verified: the product page `ban-cotton-panjabi` and the home page serve those URLs, and they return 200 image/*.
- The photos are third-party demo images: replace them with real product photos before selling.

Owner: Agent 11 (deployment). Decision: owner, 2026-12-23 (DECISION_LOG D16 follow-up): no card-based cloud; the site
runs on this Windows PC and is made public through a free Cloudflare "quick tunnel".

This is **demo / testing hosting**. It is not a real shop: Cash on Delivery plus SSLCommerz in SANDBOX mode (test payments only, no real money),
and
no e-mail is ever sent.

## How it works (one picture)

```
visitor's browser --https--> Cloudflare edge --(outbound tunnel made by your PC)--> cloudflared container
      --> web (Next.js, port 3000 inside Docker) --> api (NestJS) --> db (PostgreSQL 17) + redis
```

- Your PC opens an **outgoing** connection to Cloudflare. No router port forwarding, no open inbound port, no public IP.
- Only the `cloudflared` container talks to the internet. Database, Redis and API are reachable only inside Docker.
- The site is also open on **this PC only** at http://127.0.0.1:3390 (not reachable from other devices).
- Everything lives in a separate Docker Compose project called `kroybela-live` with its own data volumes
  (`kroybela-live_pgdata`, `kroybela-live_uploads`). Your development setup (`kroybela_*` volumes, the dev server on
  port 3000, the other local databases) is not touched.

Files: `deploy/local-tunnel/` (`compose.yml`, `new-env.ps1`, `start.ps1`, `stop.ps1`, `backup.ps1`, `smoke.sh`).

## One-time setup

1. Install **Docker Desktop** and start it (Settings > General > "Start Docker Desktop when you sign in" is useful).
2. Open PowerShell in the project folder (`C:\Project\New Ecommerce`).
3. Create the secrets file (strong random passwords, generated on your PC):
   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\new-env.ps1 -DemoCatalogue true
   ```
   - It writes `deploy\local-tunnel\.env.live` (ignored by git, readable only by your Windows user). Nothing secret is
     printed. Open it with Notepad to read your admin login: `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
   - Optional: `-AdminEmail you@yourmail.com -AdminName "Your Name"` (only on the very first run; no mail is sent).
   - `-DemoCatalogue true` loads the demo products once, on the next start (decided by the owner on 2026-12-23).
     `false` = empty shop. `force` = load again on every start (also resets the demo accounts' passwords to the
     values in `.env.live` and re-activates them; normally not wanted).
   - Running it again never changes existing passwords; it only adds missing values.
4. First start (builds the images, 5-10 minutes the first time):
   ```powershell
   powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\start.ps1
   ```

## Start / see the public URL

```powershell
powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\start.ps1
```

At the end it prints a box with `PUBLIC URL: https://<random-words>.trycloudflare.com`. Share that address.
Run the same command again any time to see the current URL (it is safe to re-run; it changes nothing if all is fine).
The URL is also stored in `deploy\local-tunnel\.env.live.url`.

Other options:

- `start.ps1 -Build`: rebuild the images after the code changed (then the containers are updated).
- `start.ps1 -Local`: no tunnel, the site works only on this PC at http://127.0.0.1:3390.

Admin panel: `<public URL>/admin` with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env.live`.

## Stop

```powershell
powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\stop.ps1             # everything offline, data kept
powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\stop.ps1 -TunnelOnly # only offline for the internet
```

Data (orders, products, uploaded images) stays in the Docker volumes. Never run `docker compose down -v` for this
project unless you really want to delete the shop's data.

## The URL changes: what that means

A quick tunnel gets a **new random address every time the tunnel starts** (after `stop.ps1`, a PC restart, a Docker
Desktop restart, or a tunnel crash). Old links stop working. `start.ps1` finds the new address and updates the API
(the API must know the address: it refuses form posts from any other origin as a CSRF protection, and builds links
with it). Only the API container is restarted for that; the database is not.

**After every PC restart or Docker restart: run `start.ps1` again.** Docker restarts the containers by itself, but the
tunnel then has a new URL that the API does not know yet, so logins, cart and checkout fail until `start.ps1` has run.

Optional: run it automatically when you sign in (Task Scheduler):

```powershell
$a = New-ScheduledTaskAction -Execute "powershell.exe" -Argument '-ExecutionPolicy Bypass -WindowStyle Hidden -File "C:\Project\New Ecommerce\deploy\local-tunnel\start.ps1"'
$t = New-ScheduledTaskTrigger -AtLogOn; $t.Delay = "PT2M"   # give Docker Desktop time to start
Register-ScheduledTask -TaskName "KroyBela live demo" -Action $a -Trigger $t
```

You still need to look up the new URL afterwards (`deploy\local-tunnel\.env.live.url`).

### Keep the PC awake

If Windows sleeps, the site is offline (the tunnel reconnects when the PC wakes; the URL normally stays the same
unless the tunnel container restarted). While the shop should be online, on mains power:

```powershell
powercfg /change standby-timeout-ac 0     # never sleep on AC power
powercfg /change hibernate-timeout-ac 0
```

Undo later with e.g. `powercfg /change standby-timeout-ac 30`. The screen may still turn off; that is fine.
Also turn off "restart automatically" for Windows Update during the hours you need the site (Settings > Windows
Update > Advanced options > Active hours).

## Backups

```powershell
powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\backup.ps1            # or: backup.ps1 before-update
```

Uses the existing `deploy/backup.sh` inside the database container (pg_dump + checksum + row-count manifest, keeps at
least 7, deletes ones older than 14 days). Files go to `deploy\local-tunnel\backups\` (ignored by git). Copy that
folder to another disk or cloud drive regularly: if the PC's disk dies, the shop's data is gone.

Uploaded images (volume `kroybela-live_uploads`) can be copied with:

```powershell
docker run --rm -v kroybela-live_uploads:/u:ro -v "${PWD}\deploy\local-tunnel\backups:/b" postgres:17-alpine tar czf /b/uploads.tgz -C /u .
```

Restore (disaster recovery) follows `engineering/BACKUP_AND_RECOVERY.md` with `deploy/restore.sh`, which is also
mounted in the db container at `/opt/kb/restore.sh`.

## Security notes

- Only the tunnel is public. Nothing listens on your network: the one local port (3390) is bound to 127.0.0.1.
- Keep `.env.live` private: it contains the admin password and all internal secrets. Never commit it, never paste it.
- Change the admin password in the admin panel if you ever showed the file to someone. If `.env.live` leaks, stop the
  site, delete the file's secret lines except `POSTGRES_*`, run `new-env.ps1` again and `start.ps1`.
- Demo catalogue accounts (only when `SEED_DEMO_CATALOGUE=true`): `admin@`, `catalog-manager@`, `order-manager@`,
  `support@example.test` (password `SEED_STAFF_PASSWORD`) and `customer@example.test` (password `SEED_DEV_PASSWORD`).
  They have strong random passwords from `.env.live`, but they exist: `admin@example.test` is a full admin. Suspend
  them in the admin panel if you do not need them.
- Anyone with the URL can register and place COD or sandbox-paid orders. Treat orders as test data.
- Keep Windows and Docker Desktop updated; use a Windows account with a password.
- The demo runs in production mode: Secure cookies, rate limits in Redis per visitor IP, no Swagger, sandbox payment
  provider off, SSLCommerz in sandbox mode only (live impossible), e-mails stored in the database only (`EmailOutbox`), never sent.

## What visitors experience

- Browse, search, cart, wishlist: normal.
- Register: works immediately and signs the visitor in. A "verify your e-mail" message is created but **never sent**
  (no mail transport). Nothing requires verification: login, checkout and account pages all work unverified. The only
  effect: guest orders placed with the same e-mail are not attached to an unverified account (by design).
- "Forgot password" cannot work (the reset e-mail is never sent). The owner can reset a customer's password only via
  the database / admin tools.
- Checkout: Cash on Delivery, or "SSLCOMMERZ" which opens SSLCommerz's sandbox page (test only; nobody is charged).
  bKash, Nagad and Card stay disabled as separate options.

## Limits

- The URL changes on every tunnel restart (see above). Cloudflare quick tunnels are meant for testing: no uptime
  guarantee, a limit of about 200 concurrent requests, and no Server-Sent Events.
- The PC must stay on, awake and online. Speed depends on your home **upload** bandwidth.
- `NEXT_PUBLIC_SITE_URL` is baked into the web image at build time. It only feeds page metadata (canonical/OpenGraph
  links, sitemap, robots). The image is built once with `http://127.0.0.1:3390` so a new tunnel URL needs no rebuild;
  the trade-off is that shared-link previews and the sitemap point at that local address. Search engines should not
  index a demo anyway. With a stable domain (named tunnel), rebuild once with
  `$env:BUILD_SITE_URL="https://shop.example.com"; start.ps1 -Build`.

## SSLCommerz sandbox payments (enabled 2026-12-23, owner decision)

- Turned on with the owner's SSLCommerz **sandbox** store. Copy or refresh the credentials from `backend\.env`
  (values are never printed), then apply:
  ```powershell
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\sslcommerz-env.ps1
  powershell -ExecutionPolicy Bypass -File deploy\local-tunnel\start.ps1
  ```
  Re-running `start.ps1` is safe: the tunnel and its URL stay as they are, and only the API is recreated.
  To turn it off, run `sslcommerz-env.ps1 -Remove` and then `start.ps1`.
- Live mode is impossible here: `compose.yml` hard-codes `SSLCOMMERZ_SANDBOX=true` and `SSLCOMMERZ_ALLOW_LIVE=false`
  (not read from `.env.live`), and the copy script refuses a source with `SSLCOMMERZ_SANDBOX=false`.
- Return and IPN addresses: `<public URL>/api/v1/payments/...`, through the tunnel. `start.ps1` keeps
  `PAYMENT_CALLBACK_BASE_URL` equal to the current public URL. It never touches the SSLCommerz keys.
- Shoppers must use the **public URL**. On `http://127.0.0.1:3390` the payment itself works, but SSLCommerz sends the
  browser back to the public URL. The guest order token is stored per site, so that page shows "order not found"
  even though the order is paid.
- A payment started before the tunnel URL changed sends its return and IPN to a dead address. Settle it with
  `POST /api/v1/admin/payments/:id/reconcile` (an API endpoint; the admin panel has no button for it yet).
- Sandbox test page: Mobile Banking > bKash shows SSLCommerz's test page with "Success" / "Failed" buttons. No card or
  OTP is needed.
- Verified 2026-12-23 (synthetic `*@example.test` guests, 1,160 BDT each):
  - `KB-261223-H6Y2PB`, Success: order CONFIRMED, payment PAID. It was marked paid only after the server-side
    validation API call, triggered by the return route.
  - `KB-261223-CZQ2SS`, Failed: order PENDING_PAYMENT, payment FAILED, not paid. The result page shows "payment
    failed" (পেমেন্ট ব্যর্থ হয়েছে).
- **FIXED (A05; verified live 2026-12-23 11:31 UTC, committed in 74605a1):** IPNs are now accepted (signScheme
  `sha256+filled:tran_date`). The history below is kept for reference.
- **Former issue (A05):** SSLCommerz's IPN reaches the API but is rejected with `verify_sign mismatch` (400). Payments
  are still confirmed correctly through the browser return route and status polling, both server-validated. If the
  shopper closes the browser before returning, the payment stays pending until the order's payment status is opened
  or the payment is reconciled through the API endpoint above. Still open after A05's first fix (redeploy
  2026-12-23 11:00 UTC). In the IPN-only test (order KB-261223-4A3FVM) the IPN was again rejected:
  - Diagnostic: missing=[tran_date] (listed in `verify_key` but not in the POST body); unsigned=[verify_sign_sha2].
  - The order stayed PENDING_PAYMENT / PENDING, i.e. not wrongly marked paid.
  - The admin panel's reconcile button (A06) can settle such payments.

## Named tunnel (stable address)

**LIVE since 2026-12-23 11:12 UTC: https://kroybela.dpdns.org** (stable; survives restarts).
- Ingress (remotely managed, from cloudflared's log): `kroybela.dpdns.org` -> `http://web:3000`.
- API: `APP_URL` = `WEB_ORIGIN` (first entry) = `PAYMENT_CALLBACK_BASE_URL` = `https://kroybela.dpdns.org`. The web image
  was rebuilt with `NEXT_PUBLIC_SITE_URL=https://kroybela.dpdns.org`.
- The quick-tunnel container is stopped (fallback: `start.ps1 -QuickTunnel`).
- Verified through the hostname:
  - home, a product page, `/api/v1/products` and `/admin/login` return 200; an unknown page returns 404.
  - canonical link, sitemap (49 URLs) and robots `Sitemap:` all use the new host.
  - Payment methods: cod and sslcommerz.
  - Guest COD order KB-261223-S62RJE: CONFIRMED.
  - Admin login POST 200, with a Secure cookie and the CSRF Origin check OK; admin API 200.
  - A forged `X-Forwarded-For: 203.0.113.88` was ignored: the session recorded the real public IP. 7 wrong logins
    with rotating forged XFF gave 401 x5, then 429.
- Note: Windows may cache "host not found" for a while after the DNS record is created. `start.ps1` asks 1.1.1.1 /
  8.8.8.8 first. If your own browser cannot open the address yet, wait a few minutes, or run `ipconfig /flushdns` in
  an administrator prompt.

**Setting it up again (for example a new hostname):** Cloudflare dashboard > Zero Trust > Networks > Tunnels > (this tunnel) >
**Public Hostname** > Add a public hostname:
- Subdomain: empty (or e.g. `shop`). Domain: `kroybela.dpdns.org`. Path: empty.
- Service: Type **HTTP**, URL **`web:3000`**. Not `localhost:3000`: the connector runs inside Docker next to the web
  container, and port 3000 on this PC is the development server.
- Save. Cloudflare creates the DNS record (a proxied CNAME to the tunnel) by itself.
- Then run `start.ps1` again.

How `start.ps1` works with the token:
- It starts `cloudflared-named` (`tunnel --no-autoupdate run`). The token comes only from the `TUNNEL_TOKEN`
  environment variable: never on the command line, never printed; cloudflared logs it as `*****`.
- It reads the hostname(s) and service from cloudflared's "Updated to new configuration" log line.
- If the hostname resolves, it sets the public origin to `https://<hostname>` (APP_URL, WEB_ORIGIN,
  PAYMENT_CALLBACK_BASE_URL) and rebuilds the web image once for that address (canonical, sitemap and robots; the
  marker file is `.env.live.build`). Then it stops the quick tunnel.
- The address then stays the same across restarts, and it is also the SSLCommerz return/IPN address.
- `start.ps1 -QuickTunnel` forces the random-address mode (fallback) and stops the named tunnel. `stop.ps1` and
  `stop.ps1 -TunnelOnly` stop both kinds of tunnel.
- If the hostname is added while the site runs in quick mode, the named connector serves it at once. But logins, cart
  and checkout on that address fail (CSRF Origin check) until `start.ps1` has been run again.
- Client IP is unchanged: Cloudflare edge -> cloudflared -> web -> api, so `TRUST_PROXY=1` stays correct. Recheck it
  once with a forged X-Forwarded-For login after the switch.

## Client IP and rate limits (technical, DECISION_LOG D14)

Chain: visitor -> Cloudflare edge -> cloudflared -> web (Next rewrite) -> api. `TRUST_PROXY=1` on the API.

- Cloudflare's edge always sets `CF-Connecting-IP` and **appends** the visitor's address to `X-Forwarded-For` (a value
  the visitor sent is kept on the left).
- cloudflared forwards the headers to `web` unchanged (it does not add its own address).
- Next's rewrite proxy passes `X-Forwarded-For` through unchanged (it only fills it with the socket address when the
  header is missing, which never happens behind Cloudflare). Server-side calls copy the incoming header (A08, D14).
- So the API receives `X-Forwarded-For: <anything forged>, <visitor IP>` from the web container. With
  `TRUST_PROXY=1` Express trusts exactly one hop and `req.ip` = the right-most entry = the address Cloudflare wrote.
  A forged header only adds entries on the left, which are ignored: each visitor has their own rate-limit bucket and
  cannot escape it. `TRUST_PROXY=2` would be wrong (a forged entry could be chosen); `false` would put all visitors in
  one bucket.
- Verified 2026-12-23 through a live quick tunnel (cloudflared 2026.12.2): an admin login sent with a forged
  `X-Forwarded-For: 203.0.113.77` created a session whose IP was the PC's real public IP; 7 wrong logins with a
  different forged XFF each gave 401 x5 then 429 (one bucket). So cloudflared adds no hop and `TRUST_PROXY=1` is right.

## Checking it works

`bash deploy/local-tunnel/smoke.sh <URL>` (Git Bash) checks home, products API, a product page, the admin login page,
places ONE guest Cash-on-Delivery order with a synthetic `smoke-...@example.test` customer, reads it back with the
order token, and checks that a foreign Origin is refused. Delete or cancel those test orders in the admin panel.

## Upgrade path (stable URL, then a real server)

1. **Named tunnel**: this is set up. See "Named tunnel (stable address)" above. Optional later: Cloudflare Access in
   front of `/admin`.
2. **Real server** (VPS or managed platform): use the reference production stack in `deploy/docker-compose.prod.yml`
   and `engineering/DEPLOYMENT_GUIDE.md` (managed PostgreSQL with backups, TLS proxy, CI deploy workflow). The same
   TRUST_PROXY reasoning applies: one trusted hop between the TLS proxy and the API.
