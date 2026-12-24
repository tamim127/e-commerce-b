# Frontend integration report (Agent 08)

Date: 2026-12-23. Storefront (Next.js 16, repo root) wired to the NestJS API (`backend/`). The adapter contract is
`engineering/contracts/frontend-adapter.md`.

## Status

| Area | State | Evidence |
|---|---|---|
| API client, error model, 401 handling | done | `src/lib/api/client.ts`, client tests |
| Catalogue SSR (home, category, product, search, sitemap, robots) from API, tagged cache + `/api/revalidate` | done | real API on kb_a08; revalidate 401/200/400 |
| Proxy 404 for unknown product slugs (`GET /products/slugs`) | done | |
| Auth (register, login, logout, me, verify email, password reset, change password, sessions); no auth data in localStorage | done | browser + curl against kb_a08 |
| Account (profile, addresses, orders, cancel); guests redirected to `/login?next=` | done | TL edit in account-shell kept |
| Cart (server source of truth, coupon, merge on login, `hasIssues` blocks checkout), wishlist sync | done | |
| Checkout (shipping/payment methods from API, quote, idempotent `POST /orders`, `redirectUrl` follow, success page reads payment status from API only) | done | sandbox redirect followed; see open items |
| Track order, contact, newsletter (double opt-in) + `/newsletter/confirm?token=`, reviews (list, eligibility, form) | done | J-FORM-03 confirm flow |
| Business info (`getSiteInfo`) in footer, contact, about, product page | done (footer added today) | |
| Flash sale from `GET /campaigns/active` (`getFlashSaleWindow`) | done today | |
| Category ids from API in product card, mega menu, home showcase | done today | production home: mega-menu subcategories carry API UUIDs; 4 hero slides |
| Client IP forwarding for server-side calls (FS-101, D14) | done today | `request-context.test.ts` |

## Changes in this pass

- Newsletter success toast now says a confirmation email was sent and asks the user to click the link
  (`src/components/home/newsletter-form.tsx`, A07 file, shared edit).
- `FlashSaleSection` uses `getFlashSaleWindow()` (API campaign in production, env window in demo). An API failure at
  request time hides the section instead of failing the home page (`src/services/promotions.service.ts`).
- Footer socials and contact list come from `getSiteInfo()` through `src/components/contact/footer-business-info.tsx`
  (same markup and classes as before). Each part streams in its own Suspense boundary whose fallback renders the
  configured values, so the footer never blocks on the API and builds without an API still prerender.
- Product card shows the API category name (`Product.categoryName`, mapped from `category.name`) and falls back to the
  sample data only in demo. Mega menu subcategories and home showcase families come from `getAllCategories()` (home
  showcase matches its hard-coded families by slug), so production ids match the products.
- FS-101: `apiFetch` accepts `forwardedFor` (server only) and sends it unchanged as `X-Forwarded-For`; caller-supplied
  `X-Forwarded-For`/`X-Real-IP`/`Forwarded` headers are removed; nothing is sent from the browser.
  `incomingRequestHeaders()` (`src/lib/api/request-context.ts`) reads `cookie` + `x-forwarded-for` from
  `await headers()`. The admin session check (`src/lib/admin/session.ts`, A06, shared edit) forwards it.
  - Deviation from the request text: `apiFetch` does not call `headers()` by itself. Most server calls run inside
    `"use cache"` (where `headers()` is not allowed and whose results are shared by all users) or during prerender
    (where `headers()` would make every page dynamic). Forwarding is therefore explicit for request-time calls.
  - Follow-up D15 (done): cached catalogue reads now send `X-Internal-Caller` when `INTERNAL_API_SECRET` is set (see
    frontend-adapter.md section 6). Previous residual, now covered by the internal-caller bucket: cached catalogue reads and `/api/search/suggestions` cache misses reach the API from the Next server
    without a client IP, so with `TRUST_PROXY=1` they share the Next server's bucket in the global limit
    (120/min/IP). Suggestions are cached per query for minutes, so this needs heavy unique-query traffic, but A01 may
    want to exempt or raise the limit for the internal caller on public GET catalogue routes.
- Not changed: the header (mobile navigation sheet) phone number still reads `SITE_CONFIG` (env); passing API values
  into that client component needs plumbing through three A07 files. Footer `TOP_CATEGORIES` links are slug based and
  match the seeded API slugs.
- Card/bKash/Nagad routing to SSLCommerz: not touched (owner decision). The storefront lists and sends exactly the
  methods `GET /payments/methods` returns, so routing is an API-side change only.

## Cookie investigation ("kb_session and kb_cart vanished after login")

Reproduced the login on the real API (kb_a08, port 4108) directly and through the Next rewrite (`next dev` on 3208)
with a guest cart:

- The login response carries two separate headers, also after the rewrite:
  `Set-Cookie: kb_session=...; Max-Age=7776000; Path=/; HttpOnly; SameSite=Lax` and
  `Set-Cookie: kb_cart=; Path=/; Expires=Thu, 01 Jan 1970 ...`. The rewrite does not merge or drop them;
  `GET /auth/me` and `GET /cart` answer 200 afterwards.
- `kb_cart` disappearing after login is by design: the API merges the guest cart into the user cart and clears the
  guest cookie (`CartService.mergeFromRequest`).
- `kb_session` is only cleared by `POST /auth/logout` and by revoking the current session. Cookies are scoped to the
  host, not the port, so every app on `localhost` (owner :3000, A06 :3206, A07 :3207, A08 :3208, A09 E2E :3209, the
  APIs) shares one `kb_session`/`kb_cart` in a browser profile. Shown with one cookie jar: after login through :3208, a
  logout sent to :4108 removed `kb_session`, and `GET /auth/me` through :3208 then returned 401. Other ways the same
  thing happens: the admin login page logs a non-staff user out again (`src/components/admin/login-form.tsx`), and a
  login on another instance replaces `kb_session` with a token that this instance's DB does not know (401).
- Conclusion: not a storefront or API defect. The failing run shared the browser pane with other agents' apps on
  localhost; the second run (no parallel activity) was fine. To avoid it, use a separate browser profile per
  instance, or `127.0.0.1` for one and `localhost` for the other. Production has a single host, so it is not affected.

## Verification (this pass)

- `npm run typecheck` (next typegen + tsc): clean.
- ESLint on changed files: clean.
- Vitest: see `engineering/status/agent-08.md` for the final count.
- Production-mode home page against the real API (kb_a08): 200; footer renders from `getSiteInfo()` (kb_a08 has no
  business info entered, so nothing is shown, as designed); 4 hero slides; mega-menu subcategories carry API UUIDs;
  no flash sale because kb_a08 has no active campaign.

## Open items

1. Browser check of the success page after a real SSLCommerz sandbox payment (needs A05 + owner credentials).
2. Defects routed to others (in `engineering/status/agent-08.md`): API `Referrer-Policy: no-referrer` breaks the
   sandbox form POST (Origin null -> 403); track-order limiter (A05) to recheck in the browser.
3. Header mobile sheet phone from `getSiteInfo()` (A07, see above).
4. Owner: decide card/bKash/Nagad routing; the storefront needs no change for it.

## Features v2 pass (#15 to #18, 2026-12-24)

- #15 coupon wallet: `/account/coupons` (new), best coupon auto-applied in the cart and checkout coupon form (`coupon-form.tsx`), removal in a tab is remembered (`kb_coupon_auto_off`).
- #16 back in stock: "স্টকে এলে জানান" under the purchase buttons of an out-of-stock product (guest email or account email), `/account/stock-alerts` (new) with removal.
- #17 cancel: `CancelOrderDialog` (reason optional, confirm step) on the account order page and on the guest success page; the old one-click confirm is gone.
- #18 invoice: `/invoice?order=` (new, outside the shop layout, `print:` styles, amount in Bangla words, tracking QR). Linked from the account order page and the success page.
- Tests added: `qr.test.ts` (reference matrices), `bangla-words.test.ts`, `api/site-features.test.ts`, `api/features-a08.test.ts` (wallet, stock alert, invoice mapping), `components/account/cancel-order-dialog.test.tsx`.
- Not done in the browser: the signed-in flows (cancel dialog, owner invoice, wallet list, stock-alert list) were checked against the API only (curl, with an `@example.test` customer). The browser sign-in step was blocked by the auto-mode permission check on reading the local test password; see the status file.
- Open: a production build of this tree was blocked by another agent route `/admin/print/invoice/[orderNumber]` (`useParams` outside `<Suspense>`), not by Agent 08 files.

