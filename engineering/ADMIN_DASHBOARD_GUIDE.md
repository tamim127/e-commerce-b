# Admin dashboard guide (Agent 06)

The staff panel lives at `/admin` in the same Next.js app as the storefront. It talks only to the NestJS API
(`/api/v1/admin/...`, same-origin through the Next rewrite) with the staff session cookie. The server checks every
permission on every request; the UI only hides what a role cannot use.

- UI code: `src/app/admin/**` (routes), `src/components/admin/**` (screens, shell, ui kit), `src/lib/admin/**` (session, permissions, fetch hooks, formatters).
- API contract for A06 endpoints: `engineering/contracts/api-admin.md`. Catalogue, orders, customers and promotions endpoints belong to A04/A05/A03 (see their contracts).
- `/admin` is `noindex` and disallowed in `robots.ts`; the proxy skips `/admin`.

## Sign in locally

1. Database: an empty Postgres database (e.g. `kb_a06` on the embedded server `127.0.0.1:54329`), migrated (`cd backend && npx prisma migrate deploy` with `DATABASE_URL` set).
2. Seed reference data, then the dev data. The dev seed refuses to run without both passwords and never stores them anywhere else:
   ```bash
   cd backend
   export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/kb_a06
   export SEED_STAFF_PASSWORD='<any strong local value>'   # all four staff accounts
   export SEED_DEV_PASSWORD='<another strong local value>' # customer@example.test
   npx tsx prisma/seed.ts && npx tsx prisma/seed-dev.ts
   ```
   Re-running both seeds is safe and resets the passwords to the values given.
3. Start the API and the web app (A06 ports; pick your own if you are another agent):
   ```bash
   # API
   cd backend && DATABASE_URL=... PORT=4106 WEB_ORIGIN=http://localhost:3206 APP_URL=http://localhost:3206 \
     TS_NODE_TRANSPILE_ONLY=true npx ts-node -r tsconfig-paths/register src/main.ts
   # Web
   NEXT_DIST_DIR=.next-a06 API_INTERNAL_URL=http://localhost:4106 NEXT_PUBLIC_APP_MODE=production npx next dev -p 3206
   ```
   `next dev` with `NEXT_DIST_DIR` appends two `.next-a06/...` include lines to `tsconfig.json`: remove them afterwards and delete `.next-a06`.
4. Open `http://localhost:3206/admin` -> redirected to `/admin/login`. Sign in with one of the seeded staff accounts:

| Email | Role | Lands on |
|---|---|---|
| `admin@example.test` | admin (all permissions) | Dashboard |
| `catalog-manager@example.test` | catalog_manager | Products |
| `order-manager@example.test` | order_manager | Inventory (first menu item it can read; Orders is in the menu) |
| `support@example.test` | support | Dashboard |

`customer@example.test` is a storefront customer; signing in at `/admin/login` shows "no permission".
Login is limited to 5 attempts per minute per IP + email (A03); running several Playwright projects back to back can trip it.

## Screens

| Route | Screen | Needs (any of) | What it does |
|---|---|---|---|
| `/admin` | Dashboard | `dashboard:read` | KPIs (orders, revenue gross/refunded/net, customers, products, inbox), 7/14/30/90-day sales chart, low-stock list, recent orders. Revenue definition: `api-admin.md`. |
| `/admin/products`, `/new`, `/[id]` | Products | `products:read` (write: `products:write`, publish: `products:publish`) | List with search/filter/sort, live vs deleted view; create draft; edit details, gallery (upload to `/media`), variants (option matrix), SEO; publish / unpublish / archive / delete / restore. |
| `/admin/categories` | Categories | `products:read` (write: `categories:write`) | Tree list, create/edit dialog (parent, order, image, filter attributes, SEO), delete. |
| `/admin/brands` | Brands | `products:read` (write: `categories:write`) | List, create/edit dialog (logo, featured, active), delete. |
| `/admin/inventory` | Inventory | `inventory:read` (adjust: `inventory:write`); tab "স্টক অ্যালার্ট" needs `products:read` | Stock per product/variant with low-stock filter; adjust dialog (add/remove or set counted value, reason, note); movement history; back-in-stock alerts list (read only: mails go out automatically on restock). |
| `/admin/orders`, `/[orderNumber]` | Orders | `orders:read` (status/cancel: `orders:write`, refund: `orders:refund`) | List with status/payment/date filters and search; a warning badge when the order has risk flags; detail with items, totals, payments, refunds, status history; risk-flag card ("ঝুঁকির সংকেত", warnings only); allowed status transitions only; cancel; refunds up to the refundable amount; links to print the invoice and the delivery label. |
| `/admin/print/invoice/[orderNumber]`, `/admin/print/label/[orderNumber]` | Print | `orders:read` (outside the panel shell, opens in a new tab) | A4 invoice (amount in Bangla words, shop block, tracking QR) and a 100 x 150 mm delivery label (recipient, COD amount still to collect, tracking QR). Data from `GET /admin/orders/:n/invoice`. |
| `/admin/abandoned-carts` | Abandoned carts | `customers:read` | Carts with items idle for 1 h / 3 h / 1 day, with customer when signed in. Call and WhatsApp links (only for a valid BD mobile number) with a prefilled reminder text; nothing is sent automatically. |
| `/admin/customers`, `/[id]` | Customers | `customers:read` (suspend: `customers:write`) | List with search/status/sort; detail with addresses and order history; suspend / activate. |
| `/admin/marketing` | Marketing | `coupons:write`, `campaigns:write` | Coupons (percent / fixed / free shipping, limits, validity, "শুধু প্রথম অর্ডারে" flag), flash sales (product picker, sale price, stock cap), campaign banners, "আজকের ডিল" (one product at a deal price until a chosen time, default end of today in Asia/Dhaka; saving replaces the running deal; "ডিল বন্ধ করুন" ends it). |
| `/admin/content` | Content | `content:write` | Pages and policies (draft/published), hero banners (desktop + mobile image, schedule, order), home sections (order, visibility). |
| `/admin/communication` | Communication | `communication:read`, `reviews:moderate` | Contact messages (status + internal note), newsletter subscribers (CSV export, unsubscribe), review moderation (approve / reject with reason). |
| `/admin/settings` | Settings | `settings:write` | Store name, tagline, contact, social links, SEO defaults; feature v2 settings: free-delivery threshold (empty = off), welcome offer (on/off, coupon code, headline, body), chat links (Messenger https URL, WhatsApp digits with country code, phone), delivery estimates inside / outside Dhaka (min <= max), festival theme (none / eid / boishakh / victory / winter). Whitelisted keys only; validation errors appear under each field. |
| `/admin/administration` | Administration | `roles:manage`, `audit:read` | Staff list and role assignment (promote an existing account), roles and permissions editor (system roles keep their name), audit log with filters. |

Shared behaviour: lists debounce search input (300 ms, `src/lib/admin/use-debounced.ts`); destructive actions use a confirm dialog that stays open with the server error if the call fails; API field errors appear under the matching field; the mobile layout opens the menu from the "মেনু খুলুন" button.

## Roles and permissions (seeded)

| Permission | admin | catalog_manager | order_manager | support |
|---|---|---|---|---|
| `dashboard:read` | yes | - | - | yes |
| `products:read` / `products:write` / `products:publish` | yes | yes | - | - |
| `categories:write` | yes | yes | - | - |
| `inventory:read` | yes | yes | yes | - |
| `inventory:write` | yes | yes | - | - |
| `media:write` | yes | yes | - | - |
| `orders:read` | yes | - | yes | yes |
| `orders:write` / `orders:refund` | yes | - | yes | - |
| `payments:read` | yes | - | yes | - |
| `customers:read` | yes | - | yes | yes |
| `customers:write` | yes | - | - | - |
| `coupons:write` / `campaigns:write` | yes | yes | - | - |
| `content:write` | yes | yes | - | - |
| `communication:read` / `communication:write` | yes | - | - | yes |
| `reviews:moderate` | yes | - | - | yes |
| `settings:write` | yes | - | - | - |
| `roles:manage` / `audit:read` | yes | - | - | - |

The source of truth is the database (`seed.ts`, editable in Administration -> roles). `admin` also holds `*`.

## Tests

- Backend unit: `cd backend && npx jest src/modules/admin-dashboard src/modules/settings src/modules/content src/modules/communication`
- Backend e2e: `DATABASE_URL=.../kb_a06 npx jest --config test/jest-e2e.config.cjs --runInBand test/a06-admin.e2e-spec.ts`
- Playwright covers sign-in, product draft + edit, COD order to processing, support-user denial, print pages + the deal and stock-alert tabs (7 cases; the gateway reconcile case is skipped unless the API runs with `PAYMENT_SANDBOX_ENABLED`). Servers already running, DB seeded:
  `E2E_BASE_URL=http://localhost:3206 E2E_API_URL=http://localhost:4106 E2E_DB_NAME=kb_a06 E2E_STAFF_PASSWORD=<SEED_STAFF_PASSWORD> E2E_WORKERS=1 npx playwright test e2e/admin --project=chromium-desktop`
  (run `chromium-mobile` separately, or wait a minute between projects, because of the login limit).

## Known limits

- Category image / brand logo cannot be removed, only replaced: the A04 DTO rejects `null` (request in DECISION_LOG). The form says the current image is kept.
- Seeded categories, brands and products use `/images/...` paths that the API's image rule (`/media/...` or `https://`) rejects. The forms send an image field only when it changed, so editing other fields works; replacing the image with an upload works too.
- Payment status cannot be set by hand (no A05 endpoint); it is read-only on the order page.
- `lowStockThreshold` business setting (seeded, default 5) is the default for new products (A04) and is not editable in Settings; per-product thresholds are edited on the product form.
- Newsletter confirmation links point to `${APP_URL}/newsletter/confirm?token=`, which needs the storefront page (A08).
- Storefront stores in the root layout also request cart / addresses / wishlist on admin pages (A08); harmless.
- `next dev` page loads take 10-20 s on first compile per route; production builds are fast.
- In the `kb-features-v2` worktree, `node_modules` is a junction outside the project root, so Turbopack fails to resolve `next` ("Could not find the Next.js package"). `next dev --webpack` runs but does not load Tailwind (no PostCSS config), so the layout is unstyled and Playwright clicks fail. For local runs there, a temporary `turbopack.root` was used and removed again (logged in SHARED_EDITS).
- "আজকের ডিল" and abandoned carts depend on A14 endpoints (`/admin/deals/today`, `/admin/carts/abandoned`); the screens show a plain message when the API answers 404.
