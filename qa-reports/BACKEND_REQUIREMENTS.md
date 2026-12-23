# BACKEND REQUIREMENTS

What the frontend now expects. All calls are isolated in `src/services/backend.service.ts` (forms) and `src/services/catalog.service.ts` (catalogue). In production mode each function throws `BackendUnavailableError` until real code replaces it, and the UI says so.

## Bugs that stay open because of the backend

| ID | Pri | Title | Status |
|---|---|---|---|
| BUG-009 | P1 | All server-facing flows are simulated: login/register accept anything, contact/newsletter/forgot-password/checkout only fake success | OPEN |
| BUG-033 | P3 | No spam/abuse protection on public forms | OPEN |
| BUG-042 | P4 | Content freshness relies on time only (1h revalidate, 24h stale-while-revalidate); no on-demand invalidation | OPEN |
| BUG-066 | P3 | An order placed as a guest is not linked to the account after the customer logs in | OPEN |

BUG-009 is the release blocker for Decision B.

## Interfaces to implement

| Frontend function | Needed behaviour |
|---|---|
| `loginRequest`, `registerRequest`, `passwordResetRequest` | Real accounts, password hashing, sessions (httpOnly cookies), rate limiting, email verification and reset mail. The frontend must stop storing the user record in localStorage once sessions exist. |
| `contactRequest`, `newsletterRequest` | Persist/forward messages; consent record for newsletter; spam protection (BUG-033). |
| `orderRequest`, `trackOrderRequest` | Server-created orders with server-side price/stock/coupon validation and server-generated order numbers; tracking by order number + phone with throttling; link guest orders to an account on login (BUG-066). |
| Payments | Not implemented anywhere. Cash on delivery is the only method and is labelled demo. Card/mobile-wallet methods need a gateway integration and server-side confirmation; the frontend must never mark a payment verified by itself. |
| Catalogue `GET {API_BASE_URL}/products` | `{ products: Product[]; reviews?: Review[] }` shaped like `src/types`. Prices already in BDT. Stock and availability per product. Response within 8s. |
| `/api/product-slugs` consumer (proxy) | The proxy builds its slug list from the catalogue; a webhook or tag-based revalidation (`revalidateTag`) should refresh catalogue and slug list when products change (BUG-042). |
| Security | CSRF protection for state-changing calls, CORS limited to the site origin (the CSP `connect-src` is `'self'` and must be widened to the API origin), HSTS at the edge. |
| Operations | Error monitoring, analytics with consent, backups and rollback (BUG-068). |

## Environment variables

`NEXT_PUBLIC_APP_MODE=production`, `NEXT_PUBLIC_SITE_URL`, `API_BASE_URL`; see `.env.example`.

## Contract tests to write once the API exists

Empty catalogue, malformed record, 500, timeout (frontend already tolerates and logs these), unknown order, expired session, validation error shape (field-level messages the forms can map to `setError`).
