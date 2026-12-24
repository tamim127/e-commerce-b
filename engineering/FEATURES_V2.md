# Features v2: 20 features + motion pack (TL plan, 2026-12-23)

Owner request: 20 new features of the kind Bangladeshi e-commerce sites have, some creative ones, and design/animation that makes the store more interactive and improves UX. KroyBela is the owner's own single shop (no multi-vendor features).

## Ground rules (all agents)
- No commit, push, deploy. Do not touch the live stack `kroybela-live` (Agent 11 redeploys at the end).
- Honest offers only: no fake countdowns, fake stock, fake "N people viewing". Countdowns use real end times; stock numbers are real.
- Every price, discount and coupon is enforced on the server. The client only displays.
- Accessibility: keyboard, focus trap in dialogs, ESC closes, `prefers-reduced-motion` disables animation, Bengali copy, touch targets >= 44 px.
- Performance: no new heavy libraries. Prefer CSS and small code. Any new dependency must be small and justified in your status file.
- Owner settings default to sensible values and are editable in /admin; a feature whose setting is empty stays hidden (e.g. chat buttons without links).
- Only Agent 14 changes `backend/prisma/schema.prisma` and creates migrations.
- Global CSS (`src/app/globals.css`) and `src/app/layout.tsx` belong to Agent 07. Others ask through `engineering/DECISION_LOG.md` Requests.
- New frontend API calls go in a NEW file per agent (`src/lib/api/features-<agent>.ts`) to avoid edit collisions; shared DTOs in `src/lib/api/dto.ts` may be appended to (log in SHARED_EDITS).
- Shared files (product page `src/app/(shop)/product/[slug]/page.tsx`, `src/components/product/product-card.tsx`, cart page): re-read before editing, make minimal insertions, log in `engineering/SHARED_EDITS.md`.
- Tests for every feature (unit and/or e2e). Run typecheck, Vitest, eslint (and backend unit/e2e) on your area before reporting.

## The 20 features

| # | Feature | Owner(s) |
|---|---|---|
| 1 | Free-delivery progress bar in cart (and mini-cart if any): "আর ৳X কিনলেই ফ্রি ডেলিভারি" | A12 (UI), A06 (setting) |
| 2 | Welcome offer popup with first-order coupon (frequency-capped, not on checkout/admin) | A12 (UI), A14 (first-order coupon rule), A06 (setting) |
| 3 | Floating chat: Messenger, WhatsApp, call (hidden when not set) | A12 (UI), A06 (setting) |
| 4 | Mobile bottom navigation (Home, Categories, Search, Cart badge, Account) | A12 |
| 5 | Sticky add-to-cart / "এখনই কিনুন" bar on the product page | A12 |
| 6 | Bangla voice search (Web Speech API, hidden when unsupported) | A12 |
| 7 | Delivery estimate on product page (inside / outside Dhaka, district picker) | A12 (UI), A06 (setting) |
| 8 | Festival theme (none / eid / boishakh / victory / winter): accent colours + light decoration | A12 (UI), A07 (CSS tokens), A06 (setting) |
| 9 | Recently viewed products (home + product page, local only) | A13 |
| 10 | Frequently bought together + "সব একসাথে কার্টে যোগ করুন" | A13 (UI), A14 (endpoint) |
| 11 | Quick view modal from product card | A13 |
| 12 | Product gallery: zoom, swipe, fullscreen | A13 |
| 13 | Gift finder quiz (/gift-finder): for whom, budget, occasion -> product list | A13 |
| 14 | Today's deal section with real countdown (server-enforced deal price) | A13 (UI), A14 (endpoint + pricing), A06 (admin) |
| 15 | Coupon wallet (/account/coupons) + best coupon auto-applied at checkout | A08 (UI), A14 (endpoints) |
| 16 | Back-in-stock alert ("স্টকে এলে জানান") + notification on restock | A08 (UI), A14 (endpoints), A06 (admin list) |
| 17 | Customer cancels own order before it ships (stock + coupon released) | A08 (UI), A05 (endpoint) |
| 18 | Printable invoice (amount in Bangla words, tracking QR) for customer and admin, plus delivery label for admin | A08 + A06 (UI), A05 (endpoint) |
| 19 | Order risk flags (fake-order warning) + abandoned carts list for staff | A06 (UI), A05 (risk flags), A14 (abandoned carts) |
| 20 | Admin sales chart (30 days), top products, low-stock alerts | A06 |

Motion pack (A07): fly-to-cart, cart badge bounce, wishlist heart burst, confetti on order success, scroll-reveal for home sections, smooth page transitions where Next supports it, card hover lift, button press feedback, skeleton shimmer, flip countdown component (A13 uses it for #14). All respect reduced motion.

## API contracts (v2)

All under `/api/v1`. Money is Taka (number). Errors use the existing `{ code, message, fieldErrors?, requestId }` shape.

### Public site settings (A06) — extend `GET /content/site`
```
freeDeliveryThreshold: number | null              // default 1500
welcomeOffer: { enabled: boolean; couponCode: string | null; headline: string; body: string } // default enabled, WELCOME10
chat: { messengerUrl: string | null; whatsappNumber: string | null; phone: string | null }   // default all null
deliveryEstimates: { insideDhaka: { minDays: number; maxDays: number }; outsideDhaka: { minDays: number; maxDays: number } } // default 1-2 / 3-5
festivalTheme: "none" | "eid" | "boishakh" | "victory" | "winter"  // default "none"
```
Admin edits these in Settings. Validation: URLs https only, WhatsApp digits with country code.

### Coupons (A14)
- Coupon model gains `firstOrderOnly: boolean` (default false). Seed `WELCOME10`: 10% off, min subtotal 500, max discount 200, firstOrderOnly, valid 365 days (dev seed and reference seed only if absent).
- `GET /me/coupons` (auth) -> `{ items: [{ code, title, type, value, minSubtotal, maxDiscount, endsAt, applicable, reason?, estimatedDiscount }] }` against the current cart.
- `GET /cart/coupons/best` (guest or auth, cart cookie) -> `{ code: string | null, estimatedDiscount: number }`.

### Back in stock (A14)
- `POST /products/:productId/stock-alerts` body `{ variantId?, email? }` (guest needs email; signed-in uses account email) -> 202. Rate limited. Idempotent per product/variant/contact.
- `GET /me/stock-alerts`, `DELETE /me/stock-alerts/:id`.
- When stock goes from 0 to > 0, queue an outbox mail to each subscriber and mark the alert notified.
- `GET /admin/stock-alerts` (paged, permission catalog:read).

### Bought together (A14)
- `GET /products/:slug/bought-together` -> `{ items: ProductSummary[] }` (max 3; co-purchase from confirmed/paid orders, fallback popular in same category; in-stock only).

### Today's deal (A14)
- `GET /deals/today` -> `{ product: ProductSummary, dealPrice: number, regularPrice: number, startsAt, endsAt, stockLeft: number | null } | null`.
- The deal price must be applied by the server in cart, quote and order while the deal is active (reuse the campaign/flash-sale pricing if it fits). Admin can set it (A06 UI).

### Abandoned carts (A14)
- `GET /admin/carts/abandoned?olderThanMinutes=60` -> carts with items, not converted, last activity older than N minutes: `{ items: [{ cartId, customer: { name, email, phone } | null, itemCount, subtotal, updatedAt }] }`.

### Orders (A05)
- `POST /me/orders/:orderNumber/cancel` body `{ reason?: string }` (auth owner, or guest with `X-Order-Token`). Allowed while the order has not moved to processing/shipped. Releases stock and coupon usage; a paid online payment gets a refund request recorded for staff (no automatic gateway refund unless the existing refund flow supports it safely). Returns the updated order.
- `GET /me/orders/:orderNumber/invoice` (owner or token) and `GET /admin/orders/:orderNumber/invoice` -> invoice view: shop info, order, lines, totals, `amountInWordsBn` ("এক হাজার পাঁচশত টাকা মাত্র"), payment status, `trackingUrl`.
- Risk flags on admin order list/detail: `riskFlags: [{ code, label }]` with codes `REPEAT_PHONE_24H` (>= 3 orders from the same phone in 24 h), `PRIOR_CANCELLED_OR_RETURNED` (count), `HIGH_VALUE_NEW_CUSTOMER` (first order above a setting, default 10000), `ADDRESS_INCOMPLETE`.

### Admin dashboard (A06)
- Sales chart data (daily revenue + orders, last 30 days), top 5 products, low-stock list (threshold setting, default 5).

## Order of work
1. Backend agents publish their endpoints early (contract above is binding; note deviations in this file under "Changes").
2. Frontend agents build against the contract; where an endpoint is not ready yet, keep the feature behind a graceful empty state.
3. A09 adds e2e coverage after the features land; A11 redeploys.

## Changes
- A05 (2026-12-24): `riskFlags` items carry an optional `count`. The invoice view adds `amountDue` and `amountDueInWordsBn`. Customer cancel is refused with 409 `PAYMENT_UNDER_REVIEW` while a payment is held AUTHORIZED. Full contract in `engineering/contracts/api-orders.md`.
- [A14] `coupons.is_public` (bool, default true) was not in the contract. It marks coupons shown in the wallet and used for the best coupon. Migration `20261223150349_features_v2_commerce`.
- [A14] `coupons.first_order_only` and `CampaignType.DAILY_DEAL` come with the same migration. Back-in-stock table `stock_alerts`.
- [A14] Admin stock-alert list uses `products:read`; the contract said `catalog:read`, which does not exist in the permission list.
- [A14] Subscribing to an in-stock item returns 409 `IN_STOCK` (the contract did not say).
- [A14] Today's deal is a `DAILY_DEAL` campaign with one product, so cart, quote and order use the existing campaign pricing. Admin GET returns `{ deal }` (the contract did not give a shape). Admin PUT/DELETE as in api-commerce.md.
- [A14] Abandoned carts: paged response (`total`, `page`, `pageSize`) on top of `items`; statuses ACTIVE and ABANDONED; permission `customers:read`.
- [A14] Coupon wallet items carry `title` (the coupon description or code) and `endsAt`.
- [A14] Not covered by e2e: a real prior order blocking WELCOME10 at order placement (unit tests cover the rule; the e2e covers the cart rejection with FIRST_ORDER_ONLY).
- A08 (2026-12-24): invoice (#18) follows the API as built, not the draft contract: `GET /me/orders/:n/invoice` returns an InvoiceView (`lines`, `subtotal`, `discount`, `shipping`, `tax`, `total`, `amountDue`, `payment{methodLabel,status,statusLabel}`, `shippingMethod` text, `amountInWordsBn`, `trackingUrl`, `shop` null when settings are empty). Client: `mapInvoice` in src/lib/api/features-a08.ts. Route: `/invoice?order=<number>` (outside the shop layout, prints without site chrome).
- A08 (2026-12-24): cancel (#17) response is the full order (`status: CANCELLED`, `cancellable: false`). A second cancel answers 409 `INVALID_STATUS_TRANSITION` with the text "অর্ডারটি প্রস্তুত করা শুরু হয়ে গেছে" (being prepared), which is wrong for an already cancelled order. For A05 to fix (message text).
