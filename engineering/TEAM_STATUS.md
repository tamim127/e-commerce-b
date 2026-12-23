# Team status

Updated by the TL from `engineering/status/agent-NN.md` (each agent keeps its own file current).

| Agent | Responsibility | Status | Completed | Remaining | Blockers |
|-------|----------------|--------|-----------|-----------|----------|
| 01 | Backend Architecture | done | config validation, app.setup (helmet, CORS, prefix, validation, error filter, request id, pino redaction, Swagger), throttling via env, health, audit, idempotency, money/pagination, test helpers, lint/prettier, .env.example, OpenAPI export; app boots with 14 modules; 76 unit + 24 e2e pass | integration re-run after fixes | |
| 02 | Database | done | schema v2 (44 models, 2 migrations, ~45 CHECKs), seeds (ref + dev), 25/25 integrity tests, docs | retention job (documented only) | |
| 03 | Authentication | done | guard (deny-by-default, CSRF origin), sessions, register/login/verify/reset/change/sessions, profile+addresses, admin customers/staff/roles, mail outbox, create-admin CLI; 90 unit + 25 e2e pass | multi-instance rate limit store (Redis) | SMS provider (OTP), mail provider |
| 04 | E-commerce | done | catalogue (search/filters/facets), admin CRUD, media upload, inventory ledger + order decrement, guest/user cart + merge, coupons, wishlist, reviews, campaigns, revalidate webhook; 57 unit + 15 e2e pass | S3 storage, image dimensions | |
| 05 | Orders and Payments | done; follow-up paused (usage limit) | shipping config, quote, idempotent transactional orders, guest token, history/cancel/track, admin orders/refunds/reconcile, COD + dev sandbox via signed webhooks, disabled real-provider adapters; 44 unit + 25 e2e pass | scheduler for expire-unpaid; campaign soldCount restock (wiring campaignId) | real gateway credentials |
| 06 | Admin Dashboard | paused (usage limit, resumes 13:46 Dhaka) | | | |
| 07 | Frontend | paused (usage limit, resumes 13:46 Dhaka) | | | |
| 08 | Integration | paused (usage limit, resumes 13:46 Dhaka) | | | |
| 09 | QA Automation | paused (usage limit, resumes 13:46 Dhaka) | | | |
| 10 | DevOps and Security | paused (usage limit, resumes 13:46 Dhaka) | | | |

## Snapshot 2026-12-23 10:15 Dhaka (TL)
- Account usage limit reached ~10:00; agents 05 (follow-up), 06, 07, 08, 09, 10 were stopped mid-task with work saved. Limit resets 13:40 Dhaka; TL resumes them then.
- Embedded Postgres had stopped with the previous session; TL restarted it (data intact, all agent DBs UTF8). `kb_integration` recreated UTF8, migrations v3 applied.
- Backend: `tsc` clean; unit 27 suites / 300 tests pass. A01's full e2e run: 135 pass, 4 fail (A04 merge test order-dependence; A09 qa-contract 2; A09 auth-matrix expectations for /orders/:n and /media), 8 skipped.
- Frontend: `tsc` clean; Vitest 16 files / 137 tests pass (95 original + 42 new).
- Open integration items: Prettier formatting of 78 backend files (A04/A05/A06/A09); `backend/.logs/` not git-ignored; A05 campaignId wiring; pg "client already executing a query" deprecation warning in e2e.
