# Cloudflare owner checklist (kroybela.dpdns.org)

Date: 2026-12-24. Source: `engineering/CAPACITY_AND_DDOS_AUDIT.md` section 2, turned into steps you can tick off.
Language: English labels with a Bengali line for the reason (কেন করবেন).

**Status of every item below: NOT VERIFIED.** The repository cannot see your Cloudflare dashboard, so nothing here is claimed
to be on. Tick each box yourself after you have done it and tested it. Free-plan limits and menu names change now and then; if a screen
looks different, the idea stays the same. Dashboard: https://dash.cloudflare.com, then choose the domain.

Do items 1-5 first (10 minutes), then 6 (the most important one), then the rest. After every change open the shop in a private window
(`https://kroybela.dpdns.org`), add a product to the cart and place a COD test order to be sure nothing broke.

---

## A. Make the connection safe

- [ ] **1. DNS: only the tunnel, no home IP.**
  Path: **DNS > Records**.
  Value: the `kroybela` record is a **CNAME** to `<tunnel-id>.cfargotunnel.com` with the **orange cloud (Proxied)**. Delete every **A or AAAA** record that contains your home IP.
  কেন: আপনার বাসার আসল IP লুকানো থাকবে, আক্রমণকারী সরাসরি আপনার PC তে আসতে পারবে না।

- [ ] **2. SSL/TLS mode = Full (strict).**
  Path: **SSL/TLS > Overview > Configure** > choose **Full (strict)**. Never "Flexible" or "Off".
  কেন: ট্রাফিক সবসময় এনক্রিপ্টেড থাকবে। (টানেল নিজেও এনক্রিপ্টেড, তবু strict রাখুন।)

- [ ] **3. Force HTTPS and modern TLS.**
  Path: **SSL/TLS > Edge Certificates**. Set: **Always Use HTTPS = On**, **Automatic HTTPS Rewrites = On**, **Minimum TLS Version = TLS 1.2**, **TLS 1.3 = On**.
  কেন: কেউ HTTP দিয়ে ঢুকলে নিজে থেকে HTTPS এ চলে যাবে।

- [ ] **4. HSTS (optional, the website already sends it).**
  The shop itself now sends `Strict-Transport-Security: max-age=15552000` (6 months) in production builds, so this item is only needed if you want Cloudflare to send it too.
  Path: **SSL/TLS > Edge Certificates > HSTS > Enable HSTS**. Values: **Max Age = 6 months**, **Include subdomains = Off**, **Preload = Off**, **No-Sniff = On**.
  Do not turn on Preload: it is hard to undo and the hostname is under a shared domain (`dpdns.org`).
  কেন: ব্রাউজার ৬ মাস পর্যন্ত শুধু HTTPS ব্যবহার করবে।

## B. Admin panel and attack protection

- [ ] **5. Security settings.**
  Path: **Security > Settings**. Set: **Security Level = Medium**, **Browser Integrity Check = On**, **Challenge Passage = 30 minutes**.
  কেন: খারাপ ব্রাউজার/স্ক্রিপ্ট আটকাবে।

- [ ] **6. Cloudflare Access: admin only for your e-mail (the biggest protection).**
  Path: **Zero Trust** (left menu, first time it asks for a team name and the free plan: choose Free, 50 users) **> Access > Applications > Add an application > Self-hosted**.
  - Application name: `KroyBela admin`. Session duration: `24 hours`.
  - Public hostname 1: Domain `kroybela.dpdns.org`, Path `admin`. Public hostname 2 (click "Add public hostname"): Domain `kroybela.dpdns.org`, Path `api/v1/admin`.
  - Policy: name `Owner and staff`, Action **Allow**, Include **Emails** = your e-mail and each staff member's e-mail. Nobody else.
  - Login methods: **One-time PIN** (Cloudflare e-mails a 6-digit code). Turn off all other methods unless you use them.
  - Test: open `https://kroybela.dpdns.org/admin` in a private window: Cloudflare asks for your e-mail and a code first, then the normal admin login appears (two logins is expected). A staff member not on the list must be refused.
  - Keep one browser logged in while you test, so a typo does not lock you out. If it breaks, delete the application and the old behaviour returns at once.
  - The payment callbacks live under `/api/v1/payments/...`, not under `/admin`, so Access does not touch them.
  কেন: এডমিন প্যানেল শুধু আপনার ইমেইলে খুলবে; পাসওয়ার্ড ফাঁস হলেও বাইরের কেউ লগইন পেজই দেখবে না।

- [ ] **7. Managed rules (known attacks).**
  Path: **Security > WAF > Managed rules**. **Cloudflare Managed Ruleset = Deploy** (usually already on for the Free plan: check). Leave "HTTP DDoS attack protection" at its default; never disable it.
  কেন: পরিচিত আক্রমণ ও DDoS নিজে থেকে আটকাবে।

- [ ] **8. Rate limiting rule (login, orders, checkout, coupons).**
  Path: **Security > WAF > Rate limiting rules > Create rule**.
  - Rule name: `KroyBela sensitive routes`.
  - If incoming requests match: **Edit expression** and paste
    `(http.request.uri.path starts_with "/api/v1/auth") or (http.request.uri.path starts_with "/api/v1/orders") or (http.request.uri.path starts_with "/api/v1/checkout") or (http.request.uri.path starts_with "/api/v1/cart/coupon")`
  - With the same characteristics: **IP**. Requests: **20** per **10 seconds**. Action: **Block**. Duration: **10 seconds** (a longer block needs a paid plan).
  - The Free plan allows about one rule. On Pro, add a second rule for search: path starts with `/api/v1/products` and the query contains `q=`, 30 requests per 10 seconds per IP, Block.
  - Do NOT include `/api/v1/payments` in this rule (payment gateway callbacks must never be blocked).
  - Mobile networks in Bangladesh share one IP between many people (CGNAT), so keep the numbers generous. If real customers report "too many requests", raise 20 to 40.
  কেন: লগইন/অর্ডার/কুপনে কেউ বারবার চেষ্টা করলে ব্লক হবে।

- [ ] **9. Custom rules (scanners and bots).**
  Path: **Security > WAF > Custom rules > Create rule**. Create:
  - (a) Name `Block scanners`, Action **Block**, expression:
    `(http.request.uri.path contains "/.env") or (http.request.uri.path contains "/.git") or (http.request.uri.path contains "/wp-") or (http.request.uri.path contains "/xmlrpc.php") or (http.request.uri.path contains "/phpmyadmin") or (http.request.uri.path contains "/admin.php")`
  - (b) Optional, only if you and your staff are always in Bangladesh: Name `Challenge admin outside BD`, Action **Managed Challenge**, expression:
    `((http.request.uri.path starts_with "/admin") or (http.request.uri.path starts_with "/api/v1/auth")) and (ip.geoip.country ne "BD")`.
    Do not enable this while you travel. Do not apply it to customers' checkout.
  - (c) Optional: Name `Challenge high threat score`, Action **Managed Challenge**, expression `cf.threat_score gt 14` (if the field exists on your plan).
  কেন: বট স্ক্যানার ও বিদেশি লগইন চেষ্টা আটকাবে।

- [ ] **10. Bot Fight Mode (WARNING: test the SSLCommerz callback afterwards).**
  Path: **Security > Settings** (or **Security > Bots**) > **Bot Fight Mode = On**.
  **Warning:** SSLCommerz calls our server directly (a server-to-server POST, the "IPN") at `POST /api/v1/payments/webhooks/sslcommerz`. Bot Fight Mode can challenge or block that call, because it looks like a bot, and on the Free plan you cannot make an exception for it.
  Test right after switching it on:
  1. Place an order with the **SSLCommerz sandbox** payment (test card from the SSLCommerz sandbox page).
  2. In the admin panel the order must become **Paid** within a minute.
  3. If it stays "Pending": open **Security > Events**, look for a blocked/challenged `POST` to `/api/v1/payments/webhooks/sslcommerz`. Turn **Bot Fight Mode Off** and test again. Then rely on items 8 and 9 instead.
  Repeat this test every time you change a Security setting.
  কেন: বট আটকাবে, কিন্তু পেমেন্ট কলব্যাক ভেঙে গেলে অর্ডার "Paid" হবে না; তাই চালু করার পর অবশ্যই পেমেন্ট টেস্ট করুন, সমস্যা হলে বন্ধ করুন।

## C. Make the site fast and cheap for your PC

- [ ] **11. Cache rules for static files and images.**
  Path: **Caching > Cache Rules > Create rule**.
  - Rule A, name `Static assets and media`. If: `(starts_with(http.request.uri.path, "/_next/static/")) or (starts_with(http.request.uri.path, "/media/")) or (starts_with(http.request.uri.path, "/_next/image"))`. Then: **Eligible for cache**, **Edge TTL = Use cache-control header if present** (the app sends long immutable headers), **Browser TTL = Respect origin**.
  - Rule B (optional), name `Public catalogue GET`. If: method is GET and path starts with `/api/v1/products`, `/api/v1/categories`, `/api/v1/brands`, `/api/v1/campaigns/active` or `/api/v1/content`. Then: **Eligible for cache**, **Edge TTL = 60 seconds**. Skip rule B if you see stale prices.
  - **Never** cache `/api/v1/cart`, `/api/v1/auth`, `/api/v1/orders`, `/api/v1/checkout`, `/api/v1/me`, `/api/v1/payments`, `/api/v1/admin`. (Public HTML pages are cached by rule C in item 11b below, which was verified safe; no other HTML.)
  - Check: reload a product photo twice and look at the response header `cf-cache-status`: first `MISS`, then `HIT`.
  কেন: ছবি/JS/ক্যাটালগ Cloudflare থেকেই যাবে, আপনার PC ও বাসার ইন্টারনেট বেঁচে যাবে। ১০০০ ভিজিটর এলে এটাই সবচেয়ে বেশি কাজে আসে।

- [ ] **11b. Cache rule for the public HTML pages (the biggest single saving for your PC).**
  Path: **Caching > Cache Rules > Create rule**. Create **two** rules, in this order (later rules win where they conflict, so the bypass rule goes **second**).
  - Rule C, name `Public HTML pages (anonymous)`. Choose **Edit expression** and paste exactly:
    ```
    (http.request.method eq "GET")
    and (http.request.uri.path eq "/"
         or http.request.uri.path in {"/categories" "/about" "/contact" "/privacy-policy" "/return-policy" "/terms"}
         or starts_with(http.request.uri.path, "/category/")
         or starts_with(http.request.uri.path, "/product/"))
    and not http.cookie contains "kb_session"
    and not http.cookie contains "kb_cart"
    and not http.request.uri.query contains "_rsc="
    ```
    Then: **Eligible for cache**; **Edge TTL = Use cache-control header if present, bypass cache if not** (the shop sends `public, s-maxage=120, stale-while-revalidate=600`); **Browser TTL = Respect origin**; leave **Cache key** at its default (it includes the full URL with the query string: do **not** tick "Ignore query string").
  - Rule D, name `Never cache private pages`, placed **after** rule C. Expression:
    ```
    starts_with(http.request.uri.path, "/admin") or starts_with(http.request.uri.path, "/account")
    or starts_with(http.request.uri.path, "/cart") or starts_with(http.request.uri.path, "/checkout")
    or starts_with(http.request.uri.path, "/api") or starts_with(http.request.uri.path, "/invoice")
    or starts_with(http.request.uri.path, "/login") or starts_with(http.request.uri.path, "/register")
    or starts_with(http.request.uri.path, "/track-order") or starts_with(http.request.uri.path, "/wishlist")
    or starts_with(http.request.uri.path, "/search") or starts_with(http.request.uri.path, "/gift-finder")
    or starts_with(http.request.uri.path, "/forgot-password") or starts_with(http.request.uri.path, "/reset-password")
    or starts_with(http.request.uri.path, "/verify-email") or starts_with(http.request.uri.path, "/newsletter")
    or http.cookie contains "kb_session" or http.cookie contains "kb_cart"
    ```
    Then: **Bypass cache**. (Rule A and B of item 11 do not overlap with these paths, except `/api/v1/products...` of the optional rule B: if you use rule B, delete `starts_with(..., "/api")` from rule D and list the private API paths of item 11 instead.)
  - Why it is safe (all measured, `loadtest/cache-safety.mjs`, 340 checks): the anonymous HTML is byte-identical to the HTML a logged-in customer gets (the header with cart count, wishlist and login state is filled in by the browser, never by the server); the shop itself already answers `private, no-store` for every account, cart, checkout, order, invoice, login, track, wishlist, search and admin page and for every API route that is not a public catalogue read; a request with a `kb_session` or `kb_cart` cookie is always `private, no-store`. Rule D repeats this at the edge as a second lock.
  - Next.js client navigation requests carry `rsc: 1` and a `?_rsc=` query: rule C skips them (the shop never labels them public either). Keep "query string" in the cache key.
  - After you change a product, category or banner in the admin, visitors may see the old HTML for up to 2 minutes (and up to 12 minutes in the worst case, the stale-while-revalidate window). For an urgent price fix use **Caching > Configuration > Purge Cache > Purge Everything**. Do not set the Edge TTL longer than the origin header.
  - Check (a private window, two loads): `curl -sI https://kroybela.dpdns.org/ | findstr /i "cf-cache-status cache-control"` shows `cache-control: public, s-maxage=120, stale-while-revalidate=600` and `cf-cache-status` goes `MISS` then `HIT`. Then `curl -sI -H "Cookie: kb_cart=x" https://kroybela.dpdns.org/` must show `cf-cache-status: BYPASS` (or DYNAMIC) and `cache-control: private, no-store`. `/cart`, `/account`, `/admin/login` must never show HIT.
  কেন: হোম, ক্যাটাগরি আর প্রোডাক্ট পেজ Cloudflare থেকেই যাবে, আপনার PC-তে শুধু প্রতি ২ মিনিটে একবার পৌঁছাবে। কার্ট বা লগইন কুকি থাকলে সবসময় সরাসরি আপনার সার্ভার থেকে আসবে, তাই কারো তথ্য অন্যের কাছে যাবে না।

- [ ] **11c. Block the internal revalidation URL from the Internet.**
  Path: **Security > WAF > Custom rules > Create rule**. Expression: `starts_with(http.request.uri.path, "/api/revalidate")`. Action: **Block**. (Only the shop's own API calls it, over the private Docker network; it is also protected by a secret, this is a second lock.)

- [ ] **12. Speed settings.**
  Path: **Speed > Optimization**. **Brotli = On**, **HTTP/3 = On**. **Rocket Loader = Off**, **Auto Minify = Off** (they can break the Next.js pages).

## D. Know when something is wrong

- [ ] **13. Alerts to your e-mail.**
  Path: **Notifications > Add**. Create: **HTTP DDoS Attack Alert** (Cloudflare DDoS protection), **Tunnel Health Alert** (a tunnel went down or degraded; the tunnel is also visible at **Zero Trust > Networks > Tunnels**, status must be HEALTHY), and **Origin Error Rate Alert** if your plan offers it. Destination: your e-mail (and a second one).
  কেন: আক্রমণ হলে বা সাইট বন্ধ হলে আপনি ইমেইল পাবেন।

- [ ] **14. Tunnel route check.**
  Path: **Zero Trust > Networks > Tunnels > (your tunnel) > Public Hostname**. The entry for `kroybela.dpdns.org` must be **Service = HTTP, URL = `web:3000`**. Nothing else is published. On your router: no port forwarding for this PC.

- [ ] **15. Outside monitor.**
  Create a free account at an uptime service (for example UptimeRobot) and monitor `https://kroybela.dpdns.org/robots.txt` every 5 minutes with an SMS/e-mail alert.
  কেন: Cloudflare নয়, বাইরের একটি সার্ভিস সাইট বন্ধ থাকলে আপনাকে জানাবে।

- [ ] **16. Emergency switch (during an attack).**
  Path: **Security > Settings > Security Level = I'm Under Attack** (every visitor gets a 5-second check). Look at **Security > Events** to see what is blocked. Switch back to **Medium** when it is over. Remember to test the SSLCommerz callback again if payments matter at that moment.
  কেন: আক্রমণের সময় জরুরি সুইচ।

---

### After everything: a 3-minute test

1. Private window: home page, product page, add to cart, COD order: works.
2. `https://kroybela.dpdns.org/admin`: Cloudflare e-mail code first (item 6), then the admin login.
3. SSLCommerz sandbox order becomes **Paid** (item 10).
4. A product photo shows `cf-cache-status: HIT` on the second load (item 11).
5. The home page shows `cf-cache-status: HIT` on the second load, and the same request with `-H "Cookie: kb_cart=x"` shows `BYPASS` and `private, no-store` (item 11b). `/cart` is never `HIT`.

What the shop does by itself (already in the code, independent of Cloudflare): per-IP rate limits in Redis on login, orders, search and the other API routes; secure cookies; no database port and no API port published; the only local port is `127.0.0.1:3390`.
