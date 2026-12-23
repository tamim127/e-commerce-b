# FRONTEND HANDOVER

For the developer who connects the backend and for the owner who supplies content. Read `API_CONTRACT_REQUIREMENTS.md` for the endpoint shapes and `PRODUCTION_BLOCKERS.md` for what stops a public launch.

## What this is

KroyBela (ক্রয়বেলা): a Bengali-first, multi-category storefront for Bangladesh. Next.js 16 (App Router, Cache Components, Turbopack), React 19, TypeScript strict, Tailwind 4, zustand, react-hook-form + zod, Vitest. Frontend only: there is no auth, database, payment, email or order backend.

## Commands

```powershell
npm install
npm run dev          # http://localhost:3000
npm run build; npm run start
npm run lint; npx tsc --noEmit; npm test
```

CI definition: `.github/workflows/ci.yml` (lint, tsc, tests, demo build, production-mode build). It has not run on a remote runner (nothing was pushed); every step passes locally.

## The one switch: demo vs production

`NEXT_PUBLIC_APP_MODE` (see `.env.example`).

| | demo (default) | production |
|---|---|---|
| Catalogue | public DummyJSON feed, bundled sample data if the feed fails (logged) | `GET {API_BASE_URL}/products`; empty (logged) until configured; failure goes to the error boundary with retry |
| Orders, coupons, offers, testimonials, stats | sample/seeded, labelled | none |
| Contact details, social links | clearly fake placeholders | shown only when `NEXT_PUBLIC_*` values are set |
| Forms needing a server | simulated and labelled "demo" | fail honestly ("service not available yet") |

## Where things live

| Area | Location |
|---|---|
| Backend boundary (forms, orders, tracking) | `src/services/backend.service.ts`, types in `src/types/api.ts` |
| Catalogue source + circuit breaker | `src/services/catalog.service.ts`, `src/lib/circuit-breaker.ts`, `src/services/remote/dummyjson.ts` (demo feed mapper) |
| Environment access | `src/config/env.ts` (services), `src/config/site.ts` (identity/business details), `src/config/promotions.ts`, `src/config/app-mode.ts` |
| 404 decisions before streaming | `src/proxy.ts` (+ `src/app/api/product-slugs/route.ts`) |
| Error reporting | `src/lib/monitoring.ts` (off unless `NEXT_PUBLIC_ERROR_REPORT_URL`), `src/app/global-error.tsx`, `src/app/(shop)/error.tsx` (use `retry()`, not `reset()`, so server errors re-fetch) |
| Lazy toast facade | `src/lib/toast.ts` + `components/ui/lazy-toaster.tsx` (sonner loads on first toast) |
| Zod | import `z` from `@/lib/zod` (jitless: the CSP has no `unsafe-eval`) |
| Persisted client state | `src/stores/*` (keys in `storage-keys.ts`, migrated from the old `bajarplus-*` names, synced across tabs, tolerant of blocked storage) |
| Security headers / CSP | `next.config.ts` (HSTS belongs to the host) |

## Rules learned the hard way (each one broke something once)

1. Never read `Date.now()`/`new Date()` in a server component or a short-lived cache: it makes the section stream late and shifts the layout. Decide "is the sale live" in the browser (`FlashSaleGate`).
2. Do not call `useSearchParams()` in the header: it turns the header dynamic. The header search box reads the term from `stores/search-query.ts`, published by the search page.
3. Wrap any code that touches `localStorage`/`sessionStorage` in try/catch, including `typeof localStorage` (it throws when storage is blocked). The whole site crashed once because of this.
4. Keep the route skeleton (`(shop)/loading.tsx`) at least one viewport tall: a short skeleton lets the footer sit in view and the streamed page pushes it away (CLS 0.84).
5. `font-display: optional` with preloaded fonts is deliberate: no swap-induced layout shift, and the brand font still applies on first view (tested at three network speeds). Removing the preload makes the system font show on first view.
6. Slides stack in one box: only the first slide's image is mounted before page load, otherwise every slide image competes with the LCP image.
7. Card/section links use `prefetch={false}` (hover still prefetches). Header utility links too. This removed 90 KB of JavaScript from the home page.
8. Prices must be positive and finite or the record is skipped (a zero price would be sellable for free).
9. Dialog/drawer code (menu, filters) is code-split and loads on first interaction/hover.

## Test tooling

- `npm test`: 95 unit/component tests (`tests/`).
- `qa-reports/tests/` (own `package.json`): the browser regression harness (Playwright, axe, Lighthouse); `qa-reports/final-regression/` holds the last full run, scripts and results. Both are excluded from the app's ESLint run because they are CommonJS tooling.
- Stable test ids: `search-input`, `product-card`, `add-to-cart`, `add-to-cart-sticky`, `cart-link`, `place-order`, `newsletter-email`.
- Fixture servers: `DEMO_FEED_URL` (feed URL) and `NEXT_DIST_DIR` (isolated build folder) exist only for tests.

## Open decisions for the owner

- Typeface/weights (four Hind Siliguri weights = about 190 KB of fonts per first visit; a variable font or fewer weights would cut it but changes the look).
- Order-number prefix `BP-` in demo data is a leftover of an earlier working name (backend decides real numbering); sample brand `bazarplus` in demo data likewise.
- Which delivery times, return period and coupon rules are real (see `CLIENT_CONTENT_REQUIRED.md`).
