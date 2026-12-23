# Agent 06 (Admin Dashboard) status

## Done
- Backend modules (all registered in app.module.ts, logged in SHARED_EDITS.md):
  - `admin-dashboard`: GET /admin/dashboard/overview, /sales-trend?days=7|14|30|90, /low-stock; GET /admin/audit-logs (+ /facets). Read-only raw SQL/Prisma; revenue definition in dashboard.metrics.ts.
  - `settings`: GET|PUT /admin/settings (whitelist, empty defaults), GET /content/site.
  - `content`: /admin/content/pages (Page model), /admin/content/banners and /home-sections (ContentBlock types HERO_BANNER/HOME_SECTION) + PUT .../order; GET /content/home, /content/pages/:slug.
  - `communication`: POST /contact, POST /newsletter (double opt-in via MailService outbox), GET /newsletter/confirm, POST /newsletter/unsubscribe; admin contact list/detail/PATCH workflow, subscriber list, CSV export, admin unsubscribe. Rate limit via @Throttle 5/10 min/IP.
- Evidence: `cd backend && npx tsc --noEmit -p tsconfig.json` -> 0 errors (whole backend, 09:20). `npx jest src/modules/{admin-dashboard,settings,content,communication}` -> 4 suites, 33 tests pass. `DATABASE_URL=.../kb_a06 npx jest --config test/jest-e2e.config.cjs --runInBand test/a06-admin.e2e-spec.ts` -> 12/12 pass (permissions 401/403, zero-state, revenue, low stock, settings+audit, pages, banners/sections, contact workflow, newsletter double opt-in + CSV, rate limit).

## In progress
- engineering/contracts/api-admin.md, then admin UI (src/app/admin).

## Next
1. Admin UI shell (login, layout guard, sidebar), then module screens.
2. robots.ts /admin disallow (shared edit, A08 file).
3. e2e/admin Playwright specs; ADMIN_DASHBOARD_GUIDE.md.

## Notes for others
- A02: seed.ts still seeds `lowStockThreshold` and `orderNotificationEmail` settings; A06 removed them from the whitelist (per-product `Product.lowStockThreshold` is used). They are ignored; you may drop them.
- A08: newsletter confirm email links to `${APP_URL}/newsletter/confirm?token=...` -> a storefront page should call `GET /api/v1/newsletter/confirm?token=` and show the result (+ unsubscribe link using the returned `unsubscribeToken`).
- A03: AuthModule not yet in app.module.ts at 09:20; my e2e imports it explicitly.

## Blockers
- none
