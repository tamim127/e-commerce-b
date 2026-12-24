# Agent 06 (Admin Dashboard) status — PAUSED mid features v2 (2026-12-23, owner stop request)

## Resumed session 2026-12-23 (all remaining items closed)
### Changes
- Duplication review of the fork-written screens (catalog/, sales/): no duplicated components or label maps; one real duplicate need: the debounce hook lived in `catalog/` only, so coupons, customers, orders, campaign product picker, contact/newsletter/reviews and content pages sent one API request per keystroke. Moved to `src/lib/admin/use-debounced.ts` and used in all 10 search lists (verified: typing "demo" -> 1 request). Picker shows "searching" while the debounce is pending.
- Bug: seeded categories, brands and products use `/images/...` paths that the API image rule rejects, so saving ANY seeded category/brand/product failed (400 `image` / `images.0.url`). Fix: forms send `image`/`logo` only when changed; product form omits `images` on PATCH when the gallery is unchanged (API keeps it). Verified 200 + gallery kept.
- Security: admin login `<form>` had no `method`; a submit before hydration did a native GET with email + password in the URL (seen in the browser). Added `method="post"`. Same issue in storefront forms -> request to A08 (DECISION_LOG).
- A11y: row buttons with identical names now have contextual names (contact "দেখুন", role "সম্পাদনা", staff "রোল", banner/section "সম্পাদনা"). Brand form shows the "current logo kept" hint like the category form.
- Wrote engineering/ADMIN_DASHBOARD_GUIDE.md.
- DECISION_LOG requests: A04 (category image / brand logo DTO must accept null), A02 (remove unused `orderNotificationEmail` seed row; KEEP `lowStockThreshold`, A04 reads it as the new-product default), A08 (form method).

### Evidence
- Browser (API 4106 + Next dev 3206, kb_a06 reseeded with fresh local passwords kept only in the A06 scratchpad): categories list + edit save; brands list + edit + remove-logo hint; inventory list, adjust (+3, 201) and movement history; seeded product edit save; order detail (KB-T-1, KB-T-5 with refunds); customers list, debounced search, detail; marketing coupons edit save, flash-sale form + product picker, banners tab; content hero banner dialog with real upload (POST /admin/media 201); communication contact dialog (status RESOLVED + note, 200), reviews tab; administration roles tab + role dialog. No console errors from these screens.
- Root `npx tsc --noEmit`: no errors in admin files; `npx eslint src/app/admin src/components/admin src/lib/admin e2e/admin` clean.
- Backend unit (admin-dashboard, settings, content, communication): 33/33. Backend e2e `test/a06-admin.e2e-spec.ts` on kb_a06: 12/12.
- Playwright e2e/admin (TL's version kept): chromium-desktop 5/5, chromium-mobile 5/5 (mobile run separately: back-to-back projects trip the 5/min login limit).

### Left / for others
- A04: null image/logo in category/brand DTOs (then send `null` on clear). Seed images vs DTO rule: consider allowing `/images/` or migrating seed paths (A02/A04).
- A02: remove `orderNotificationEmail` seed row.
- A08: `method="post"` on storefront forms; newsletter confirm page; storefront stores firing on admin pages.
- A05: manual payment status endpoint (UI read-only; confirm intent).
- kb_session cookie vanishing: not reproduced this session.

### Runtime cleanup
- API (PID 94484) and Next dev (PID 99204) stopped; .next-a06 deleted; the 2 `.next-a06` lines removed from tsconfig.json (file now equals HEAD).


## Features v2 (engineering/FEATURES_V2.md) — PAUSED, resume point
State: every touched file compiles (root tsc: no admin errors; backend tsc: only A05's in-progress orders.service.ts errors); eslint clean on touched files. No servers running. Nothing committed.

### (a) Settings — DONE (backend + admin UI); A08/A04 not yet told
- Backend: `backend/src/modules/settings/settings.registry.ts` (typed kinds int/bool/enum; new keys freeDeliveryThreshold 1500 nullable, welcomeOfferEnabled / CouponCode WELCOME10 / Headline / Body, chatMessengerUrl / chatWhatsappNumber / chatPhone, deliveryInside/OutsideDhakaMin/MaxDays 1-2 / 3-5, festivalTheme, highValueOrderThreshold 10000 (private), lowStockThreshold 5 (private); numbers stored as JSON numbers, which A04 needs), `dto/update-settings.dto.ts` (https-only Messenger, WhatsApp digits with country code, null rejected for non-nullable ints), `settings.service.ts` (typed values, JSON null, merged min<=max check -> 400 fieldErrors). GET /content/site now has freeDeliveryThreshold, welcomeOffer, chat, deliveryEstimates, festivalTheme exactly as the contract.
- Tests: `settings.spec.ts` 14/14; `test/a06-admin.e2e-spec.ts` 14/14 on kb_a06 (new: v2 settings + /content/site shape, top products). NOTE: that e2e truncates kb_a06 -> reseed before browser checks.
- Admin UI: `src/lib/admin/settings-form.ts` (groups, draft<->API conversion, local validation incl. Bengali digits) + `settings-form.test.ts` (6 tests; admin Vitest 11/11); `src/components/admin/screens/settings-screen.tsx` rewritten to use it (checkbox / select / number fields). NOT browser-checked yet.
- TODO: DECISION_LOG note to A08 (getSiteInfo mapper: new public fields, additive) and A04 (lowStockThreshold now editable in Settings); update api-admin.md settings section.

### (c) Dashboard — backend DONE, UI DONE, not browser-checked
- `admin-dashboard/dashboard.service.ts` topProducts() + controller GET /admin/dashboard/top-products?days=7|14|30|90&limit=1..20 (default 30 / 5; units from orders not PENDING_PAYMENT / CANCELLED / RETURNED); e2e case passes. Sales trend already had 30-day revenue + orders; low-stock list already existed (per-product threshold; the default for new products comes from the setting).
- UI: `src/components/admin/sales-chart.tsx` orders line on a right scale + legend (still dependency-free SVG); `screens/overview-screen.tsx` top-5 products card beside recent orders.
- TODO: document in api-admin.md.

### (b) Admin screens — NOT STARTED (only planning + dependency)
- Dependency installed: qrcode-generator@2.0.4 (MIT, zero deps, ~52 KB ESM; render via isDark -> one SVG path, no HTML injection). Logged in SHARED_EDITS. Not imported yet.
- Planned file (NOT written): `src/lib/admin/v2.ts` with types + helpers: riskFlagsOf / RISK_FLAG_LABELS, bdPhoneToIntl / telHref / whatsappHref, cartReminderMessage, AbandonedCart, StockAlertRow, AdminTodayDeal + validateDeal, InvoiceData + toInvoiceData (A05 invoice endpoint; fallback = admin order detail + /content/site; QR fallback URL /track-order?order=<n>), codAmountOf, qrPath. Then a Vitest file for it.
- Next steps in order:
  1. Write v2.ts + test.
  2. Risk badges: add `riskFlags?` to AdminOrderListItem / AdminOrderDetail (sales-types.ts); badges in orders-list-screen.tsx and order-detail-screen.tsx (hidden when absent).
  3. Print pages outside the panel shell: `src/app/admin/print/invoice/[orderNumber]/page.tsx` and `src/app/admin/print/label/[orderNumber]/page.tsx` (client fetch, print: variants, links from order detail).
  4. Coupon form firstOrderOnly checkbox (coupons-panel.tsx): send only when true or when the coupon from the API has the field (avoids 400 before A14 ships it).
  5. Marketing tab "today's deal": proposed admin API (not in the contract) GET/PUT/DELETE /admin/deals/today {productId, variantId?, dealPrice, startsAt, endsAt, stockLimit?}; 404 -> "not available yet". Append to FEATURES_V2.md Changes + DECISION_LOG request to A14.
  6. Inventory tab "stock alerts" (GET /admin/stock-alerts; the contract says catalog:read, which does not exist -> propose products:read).
  7. New route /admin/abandoned-carts (nav under sales, anyOf customers:read) with tel: / wa.me quick actions.
  8. Browser check all v2 screens on 4106/3206 with kb_a06 reseeded; admin Playwright case for settings save (+ print page if practical); update ADMIN_DASHBOARD_GUIDE.md and api-admin.md.

## A05 request: payment reconcile UI (2026-12-23) — DONE
- New `src/components/admin/sales/payment-actions.tsx`; wired into `order-detail-screen.tsx` (new "গেটওয়ে" column shown only with payments:read + orders:write). Reconcile (non-COD rows) POSTs {} to /admin/payments/:id/reconcile, shows a one-line result (role=status), toasts, reloads the order. SSLCOMMERZ + AUTHORIZED rows also get "ঝুঁকি গ্রহণ করে পরিশোধিত করুন" behind ConfirmDialog (POST {acceptRisk:true}; dialog keeps the server error if refused).
- Helpers in `src/lib/admin/sales-types.ts` (ReconcileResult, RECONCILE_PERMISSIONS, isRiskHeld, canReconcilePayment, describeReconcile) + Vitest `src/lib/admin/sales-types.test.ts` 5/5.
- e2e/admin: new case "admin reconciles a gateway payment with the provider" (sandbox order; skips if the API disables sandbox) + support-user API 403 on reconcile. Run on kb_a06 (API with PAYMENT_SANDBOX_ENABLED): chromium-desktop 6/6, chromium-mobile 6/6.
- Browser: flipped one kb_a06 test payment to SSLCOMMERZ/AUTHORIZED, saw both buttons, confirmed accept-risk -> 200, result line shown (gateway UNKNOWN: no SSLCommerz credentials locally), status unchanged; payment restored to SANDBOX/PENDING.
- tsc (admin + e2e) and eslint (src/components/admin/sales, src/lib/admin, e2e/admin) clean. Servers I started were stopped; .next-a06 removed; tsconfig .next-a06 lines removed.
- Note for A05: a riskLevel/riskHold field on the admin PaymentView would make the gate explicit; current gate relies on SSLCommerz AUTHORIZED only meaning risk hold.

## Done (earlier session)
### Backend (registered in app.module.ts; logged in SHARED_EDITS.md)
- `admin-dashboard`: GET /admin/dashboard/overview, /sales-trend?days=7|14|30|90, /low-stock; GET /admin/audit-logs (+ /facets). Revenue definition: dashboard.metrics.ts + engineering/contracts/api-admin.md.
- `settings`: GET|PUT /admin/settings (whitelist, empty defaults), GET /content/site (@Public).
- `content`: pages (Page model), hero banners + home sections (ContentBlock HERO_BANNER/HOME_SECTION) incl. PUT .../order; GET /content/home, /content/pages/:slug (@Public).
- `communication`: POST /contact, POST /newsletter (double opt-in via MailService outbox), GET /newsletter/confirm, POST /newsletter/unsubscribe (all @Public, @Throttle 5/10 min/IP); admin contact workflow, subscribers, CSV export, admin unsubscribe.
- Evidence (earlier today): backend tsc 0 errors; `npx jest src/modules/{admin-dashboard,settings,content,communication}` 33/33; `DATABASE_URL=.../kb_a06 npx jest --config test/jest-e2e.config.cjs --runInBand test/a06-admin.e2e-spec.ts` 12/12.
- Contract doc: engineering/contracts/api-admin.md.

### Admin UI (src/app/admin, src/components/admin, src/lib/admin) — all screens written
- Foundation: login (/admin/login), (panel)/layout.tsx session gate (/auth/me behind Suspense, redirect when signed out, "no permission" for non-staff), AdminShell (collapsible sidebar, mobile drawer, logout), permission-aware nav, ui kit, tabs, confirm dialog, image upload (/admin/media), useApiQuery/useMutation, Bengali formatters, noindex metadata.
- Screens: Overview (KPIs + SVG chart + low stock + recent orders); Products list/new/[id] (gallery, variants, publish/archive), Categories, Brands, Inventory (catalog fork); Orders list/[orderNumber] (status, cancel, refunds), Customers list/[id] (suspend/activate), Marketing (coupons, flash sales, banners) (sales fork); Settings, Content (pages, hero banners, home sections), Communication (contact, newsletter + CSV, reviews moderation), Administration (staff + role assignment, roles & permissions, audit log).
- Evidence: root `npx tsc --noEmit` no errors in admin files; `npx eslint src/app/admin src/components/admin src/lib/admin` clean (no lint-disable comments).
- Manual check in browser against API 4106/kb_a06 + Next dev 3206: login redirect, dashboard (live data), products list, settings, content, communication, administration (staff list) all rendered real data.
- robots.ts already disallows /admin and proxy.ts skips /admin (A08) — no shared edit needed.

### Playwright (e2e/admin/admin.spec.ts)
- 5 specs: unauthenticated redirect + wrong password, admin login + dashboard + noindex, product create + edit, COD order -> PROCESSING, support user denied settings/roles (UI + API 403).
- Last run (chromium-desktop, reusing 3206/4106): 4 passed, 1 failed = product spec, cause = test selector ambiguity `getByLabel("বিবরণ")` also matches "SEO বিবরণ". Fix NOT yet applied: change line ~88 to `page.getByLabel("বিবরণ", { exact: true })`, then rerun.

## Next (exact) — from the earlier session; all items done in the resumed session above
1. Apply the selector fix above in e2e/admin/admin.spec.ts and rerun:
   `E2E_BASE_URL=http://localhost:3206 E2E_API_URL=http://localhost:4106 E2E_DB_NAME=kb_a06 E2E_STAFF_PASSWORD=<SEED_STAFF_PASSWORD used for kb_a06> E2E_WORKERS=1 npx playwright test e2e/admin --project=chromium-desktop`
   (servers: API `cd backend && DATABASE_URL=.../kb_a06 PORT=4106 WEB_ORIGIN=http://localhost:3206 APP_URL=http://localhost:3206 TS_NODE_TRANSPILE_ONLY=true npx ts-node -r tsconfig-paths/register src/main.ts`; web `NEXT_DIST_DIR=.next-a06 API_INTERNAL_URL=http://localhost:4106 NEXT_PUBLIC_APP_MODE=production npx next dev -p 3206`; kb_a06 seeded with seed.ts + seed-dev.ts using SEED_STAFF_PASSWORD/SEED_DEV_PASSWORD — the local value is in the A06 scratchpad only, reseed with any new value if lost).
2. Click-through of the remaining screens not yet opened in the browser: categories, brands, inventory, orders detail, customers, marketing, content dialogs (banner upload), communication dialogs, roles dialog.
3. Re-run backend unit + e2e (TL ran Prettier over backend files since).
4. Write engineering/ADMIN_DASHBOARD_GUIDE.md (sign-in with dev seeded accounts admin/catalog-manager/order-manager/support @example.test, each module, permission matrix — see api-admin.md table).
5. Delete .next-a06 after any run.

## Notes / defects for others
- Observed once in the browser pane: kb_session cookie disappeared mid-session while the DB session stayed valid (not revoked); not reproduced. Watch in A09's runs.
- Storefront stores (A08) fire /cart, /me/addresses, /me/wishlist requests on admin pages (root layout); harmless but unneeded.
- A04 admin-products reads `lowStockThreshold` business setting (removed from A06 whitelist; falls back to 5). Category/brand DTOs cannot clear image/logo (null rejected).
- A02 seed still seeds `lowStockThreshold`/`orderNotificationEmail` settings (ignored).
- A08: newsletter confirm link is `${APP_URL}/newsletter/confirm?token=` -> needs a storefront page calling GET /api/v1/newsletter/confirm.
- No admin endpoint to set payment status manually (A05); UI shows it read-only.

## Runtime cleanup
- API (PID 22748) and Next dev (PID 19152) I started were stopped; .next-a06 deleted. Nothing of mine left running.

## Resumed session 2 (2026-12-24): features v2 admin screens
### Done (tested)
- Risk flags: warning badge on the orders list; "ঝুঁকির সংকেত" card on the order detail (server label kept, it carries the count).
- Print: `/admin/print/invoice/[orderNumber]` and `/admin/print/label/[orderNumber]` (outside the panel shell, Suspense-wrapped), data from `GET /admin/orders/:n/invoice` (shop block: name / nameEn / phone / email / address). QR code via qrcode-generator (`src/lib/admin/v2.ts` `qrPath`, one SVG path). Links on the order detail.
- Inventory: "স্টক অ্যালার্ট" tab (`GET /admin/stock-alerts`, read only), shown with `products:read`.
- Coupons: "শুধু প্রথম অর্ডারে প্রযোজ্য" checkbox (`firstOrderOnly`), badge in the list.
- Marketing: "আজকের ডিল" tab on A14's `GET|PUT|DELETE /admin/deals/today` (`{ deal }` response, `ProductPicker` reused from campaigns-panel). 404 shows a plain message. Browser-checked create + end.
- Abandoned carts: `/admin/abandoned-carts` on `GET /admin/carts/abandoned` (customers:read), call and WhatsApp links only for valid BD mobile numbers; nav item added.
- Helpers + tests: `src/lib/admin/v2.ts`, `v2.test.ts` (riskFlagsOf, BD phone, WhatsApp/tel links, codAmountOf, qrPath, validateDeal). Admin Vitest 25/25.
- Playwright `e2e/admin/admin.spec.ts`: new case "prints an invoice and delivery label ..., opens the v2 marketing and stock tabs". Desktop 6 passed + 1 skipped (sandbox reconcile), mobile 6 passed + 1 skipped.
- Bug found and fixed: invoice print read `shop.storeName` but the API sends `shop.name`.

### Environment notes
- Worktree Turbopack cannot resolve `next` through the node_modules junction; a TEMPORARY `turbopack.root` in next.config.ts was used for the e2e run and reverted (SHARED_EDITS 09:45 and 10:05).
- Login limit (5/min) trips when two projects run back to back: wait ~90 s between them.

### Left
- Not browser-checked: the abandoned-carts list with real carts, the deal's product name when the user lacks products:read.
- Cross-agent: see DECISION_LOG (A05 ADDRESS_INCOMPLETE on a store-pickup order; A14 deal/carts endpoints verified against the running API).
