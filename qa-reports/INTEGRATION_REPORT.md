# INTEGRATION REPORT

Generated 2026-12-21T12:54:56.149Z.

## Integration inventory
| Integration | Real or simulated | Evidence | Status |
|---|---|---|---|
| DummyJSON product feed (https://dummyjson.com/products?limit=200) | REAL, read-only, public demo data | server fetch, cached 1 h | works; 194 products → 184 mapped (10 vehicles excluded) |
| /api/search/suggestions | REAL (internal route handler) | GET/HEAD/OPTIONS ok, POST 405, no CORS, no rate limit | works |
| cdn.dummyjson.com images | REAL (via next/image optimiser) | 200s | works; no fallback if it fails (BUG-038) |
| Authentication | SIMULATED (localStorage flag; any credentials) | FORM/SEC tests | not a real integration (BUG-009) |
| Registration, password reset | SIMULATED | setTimeout, no request | BUG-009 |
| Contact form, newsletter | SIMULATED | 0 network writes; success shown offline | BUG-009 |
| Checkout / orders | SIMULATED (localStorage + 2 seeded orders) | 0 network writes | BUG-009, BUG-031 |
| Payments (COD, bKash, Nagad, card) | NONE (labels; wallet/card fields marked simulation) | no gateway | BLOCKED |
| Coupons, geography, brands, reviews fallback | MOCK static data | src/data | BUG-055 |
| CMS, Wix, CRM, email, analytics, monitoring | NONE | - | not present |

## Boundary of responsibility
- **Frontend (this repo):** rendering, client validation, cart/wishlist state, caching headers, search suggestions endpoint.
- **Backend (NestJS + MongoDB, not built):** auth/sessions, product catalogue and pricing, coupons, orders, payments, notifications, contact/newsletter storage, server-side validation, rate limiting.
- **Third parties (none today):** payment gateway, email/SMS provider, CRM, analytics/error monitoring, CDN.

## Upstream status handling (simulated with a QA fetch stub; not real outages)
| Upstream | Page result |
|---|---|
| 200 | HTTP 200, no error text (36 ms) |
| 201 | HTTP 200, no error text (37 ms) |
| 204 | HTTP 200, no error text (26 ms) |
| 400 | HTTP 200, no error text (163 ms) |
| 401 | HTTP 200, no error text (47 ms) |
| 403 | HTTP 200, no error text (42 ms) |
| 404 | HTTP 200, no error text (38 ms) |
| 409 | HTTP 200, no error text (37 ms) |
| 422 | HTTP 200, no error text (29 ms) |
| 429 | HTTP 200, no error text (29 ms) |
| 500 | HTTP 200, no error text (24 ms) |
| 503 | HTTP 200, no error text (23 ms) |

Failure modes on a separate server instance: network failure, HTTP 500/429, invalid JSON, empty feed, partial/null fields, 10 s delay. Results: 0 page errors in every mode, but the catalogue is **silently replaced by bundled sample data** (BUG-036), an empty feed is treated as a failure, one null field drops the whole feed (BUG-035) and each uncached request waits up to 8 s during an outage. A true "hang" could not be simulated (stub ignores the abort signal).

## Caching
pages `s-maxage=3600, stale-while-revalidate=82800`; static assets immutable; images max-age 14400; time-based revalidation only (BUG-042).

## What is NOT verified
Any create/update/delete operation, server-side validation, payment confirmation, order persistence, CRM/email delivery, API version compatibility — no backend exists (API-020…023, FORM-029…033, SHOP-022…029 are BLOCKED/FAIL).

## Result counts
API {"PASS":15,"FAIL":5,"BLOCKED":3,"NOT_TESTED":1,"N/A":3}; HTTP {"PASS":12,"FAIL":0,"BLOCKED":0,"NOT_TESTED":0,"N/A":0}
