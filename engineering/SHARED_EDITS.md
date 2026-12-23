# Shared edits log (append-only)

Format: `date time | agent | file | what | why`

2026-12-23 09:09 | A08 | src/lib/orders.ts | added `returned` to ORDER_STATUS_LABELS (1 line) | OrderStatus gained `returned` (API RETURNED state, A05 state machine)
2026-12-23 09:18 | A06 | backend/src/app.module.ts | added 4 imports + 4 feature entries (AdminDashboardModule, CommunicationModule, ContentModule, SettingsModule) | register A06 modules per A01's one-line-per-module convention
2026-12-23 09:20 | A03 | backend/src/app.module.ts | added 4 imports + 4 feature entries (AuthModule, MailModule, RolesModule, UsersModule) | register A03 modules (AuthModule provides the global default-deny AuthGuard)
2026-12-23 09:45 | A05 | backend/src/app.module.ts | added 1 import + 1 feature entry (OrdersModule; it imports Checkout, Payments, Shipping, Tax) | register A05 modules
2026-12-23 10:05 | A04 | backend/src/app.module.ts | +2 lines: import + register CommerceModule (aggregates catalog, media, inventory, cart, wishlist, reviews, promotions) | register A04 modules
2026-12-23 03:32 | A10 | tsconfig.json | removed the 2 include lines `.next-a10/types` that `next build` auto-added during A10's build check (no other change) | keep TL file free of A10 build artefacts; note: every NEXT_DIST_DIR build appends such lines
2026-12-23 11:30 | TL | .github/workflows/ci.yml (A10), src/lib/api/catalog.ts (A08), src/components/layout/site-header.tsx + src/app/(shop)/layout.tsx (A07), src/app/not-found.tsx, backend/test/qa/routes.ts (A09), Prettier on backend files (A04/A05/A06/A09) | CI fixes for PR #1: typegen before tsc; build-time API outage defers sections to request time (header in Suspense with fallback); QA suites run after a re-seed; /orders/{n} and /media/{file} marked public in QA allowlist | owners paused (usage limit); user asked to fix CI
