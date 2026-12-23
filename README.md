# ক্রয়বেলা (KroyBela): storefront frontend

Bengali-first, multi-category e-commerce storefront for Bangladesh. Next.js 16 (App Router, Cache Components), React 19, TypeScript, Tailwind 4, zustand, react-hook-form + zod, Vitest.

This repository is **frontend only**. There is no auth backend, database, payment gateway, email delivery or order management. Every server-facing operation goes through `src/services/backend.service.ts`, which is the single place to replace with real API calls.

## Commands

```powershell
npm install
npm run dev        # http://localhost:3000
npm run build
npm run start
npm run lint
npm test           # Vitest
```

## Modes

`NEXT_PUBLIC_APP_MODE` (see `.env.example`):

| Mode | Behaviour |
|---|---|
| `demo` (default) | Catalogue from the public DummyJSON feed (bundled sample data if the feed fails, logged), seeded sample orders, sample testimonials, placeholder contact details, simulated form success labelled as demo. |
| `production` | No sample data, no seeded orders, no testimonials, no placeholder business details. Forms that need a backend show "service not available yet" instead of pretending to succeed. The catalogue comes from `API_BASE_URL` (`GET /products`), and is empty (logged) until that is configured. |

## Environment

All variables are listed in `.env.example`. `NEXT_PUBLIC_SITE_URL` is required for production builds (canonical URLs, sitemap, Open Graph). Business details (phone, email, address, social links, support hours, flash-sale window) come from `NEXT_PUBLIC_*` variables; in production mode nothing is shown for a value that is not set.

## Before launch

See `qa-reports/CLIENT_CONTENT_REQUIRED.md` (content and legal copy the owner must supply) and `qa-reports/BACKEND_REQUIREMENTS.md` (what the backend must provide).

## Notes

- Security headers (including a CSP) are set in `next.config.ts`; HSTS and TLS belong to the hosting layer.
- Zod runs in `jitless` mode (`src/lib/zod.ts`) so the CSP needs no `unsafe-eval`. Import `z` from `@/lib/zod`.
- `qa-reports/` holds isolated QA tooling and reports with its own `package.json`; it is excluded from the app's ESLint run.
