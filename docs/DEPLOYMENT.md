# Deployment, rollback and monitoring notes

This file records what the frontend needs from its hosting; it does not choose a host.

## Before the first deploy

1. Copy `.env.example` to the host's environment settings and set at least `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_APP_MODE=production`, `API_BASE_URL`, and the business details listed in `qa-reports/CLIENT_CONTENT_REQUIRED.md`.
2. Build with the same Node major version as CI (`.github/workflows/ci.yml`, Node 22): `npm ci && npm run build`.
3. Run `npm run lint`, `npx tsc --noEmit` and `npm test`; all must pass.
4. Check the response headers (CSP, nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options) on the deployed URL. Add HSTS at the CDN/host (it is intentionally not set in the app because it depends on TLS being in place).
5. Widen the CSP `connect-src` in `next.config.ts` to the API origin once the backend exists.

## Rollback

The build output is immutable and environment variables are baked in at build time (`NEXT_PUBLIC_*`). Roll back by redeploying the previous build artifact or commit; do not edit environment variables on a running build. If the catalogue API is the failing part, the site degrades per `src/services/catalog.service.ts` (production mode: the error boundary with a retry button, no sample data) and a circuit breaker stops repeated calls for 30 seconds.

## Monitoring

- Runtime errors go through `src/lib/monitoring.ts`. Set `NEXT_PUBLIC_ERROR_REPORT_URL` to an endpoint that accepts a JSON POST; without it errors only reach the browser console.
- Analytics are not installed. Add them behind a consent banner (privacy policy copy needs legal review first).
- Server logs: the catalogue service logs `[catalog]` lines for every feed failure.

## Still owned by the business

Hosting choice, domain and TLS, uptime monitoring, log retention, backup of the real backend, on-call process.
