# Blockers (external or decision-dependent)

| # | Blocker | Impact | Owner needed | Workaround in place |
|---|---|---|---|---|
| B1 | Docker daemon not running locally | `docker compose up` not verified here | Machine owner | Embedded Postgres for all local runs |
| B2 | No payment merchant accounts/credentials (Stripe, SSLCommerz, bKash, Nagad) | Only COD + sandbox | Business | Provider interface + disabled adapters |
| B3 | Shipping fees, delivery zones, tax/VAT rules unconfirmed | Totals use configurable assumptions | Business | Seeded config rows marked UNCONFIRMED |
| B4 | Real business content (catalogue, contact, legal pages) | Production shows empty states | Business | Admin CMS to enter it |
| B5 | Email provider (SMTP/API) | Verification/reset emails captured, not sent | Business/DevOps | Outbox transport |
| B6 | Hosting, domain, TLS, CDN, monitoring vendor | No deployment | Business/DevOps | Pipelines prepared, not activated |
