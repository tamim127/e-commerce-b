# Blockers (external or decision-dependent)

| # | Blocker | Impact | Owner needed | Workaround in place |
|---|---|---|---|---|
| B1 | ~~Docker daemon not running locally~~ RESOLVED 2026-12-23: Docker Desktop running; Redis container kb-redis | - | - | - |
| B2 | No payment merchant accounts/credentials (Stripe, SSLCommerz, bKash, Nagad) | Only COD + sandbox | Business | Provider interface + disabled adapters |
| B3 | Shipping fees, delivery zones, tax/VAT rules unconfirmed | Totals use configurable assumptions | Business | Seeded config rows marked UNCONFIRMED |
| B4 | Real business content (catalogue, contact, legal pages) | Production shows empty states | Business | Admin CMS to enter it |
| B5 | Email provider (SMTP/API) | Verification/reset emails captured, not sent | Business/DevOps | Outbox transport |
| B6 | Hosting, domain, TLS, CDN, monitoring vendor | No deployment | Business/DevOps | Pipelines prepared, not activated |
| B7 | SSLCommerz sandbox credentials (store id + store password from developer.sslcommerz.com) | Live sandbox test of the SSLCommerz adapter; mocked tests run without them | Owner | Adapter built and unit-tested against the documented API |
