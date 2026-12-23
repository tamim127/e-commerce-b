# Team status

Updated by the TL from `engineering/status/agent-NN.md` (each agent keeps its own file current).

| Agent | Responsibility | Status | Completed | Remaining | Blockers |
|-------|----------------|--------|-----------|-----------|----------|
| 01 | Backend Architecture | stopped (saved) | Redis module + Redis rate limits + readiness; unit 322 pass, foundation e2e 31 pass | all-module run on Redis DB 15 (fix A05 mid-edit), .env keys | - |
| 02 | Database | done | schema v2 (44 models, 2 migrations, ~45 CHECKs), seeds (ref + dev), 25/25 integrity tests, docs | retention job (documented only) | |
| 03 | Authentication | done (wave 2) | Redis-backed auth limiter with in-memory fallback (hashed keys, atomic Lua INCR+PEXPIRE); CrossSiteCallback (narrow, one route); 104 unit + 28 e2e pass | A01 env keys; A08 verify-email/reset-password pages | no SMS provider; no mail provider |
| 04 | E-commerce | done | catalogue (search/filters/facets), admin CRUD, media upload, inventory ledger + order decrement, guest/user cart + merge, coupons, wishlist, reviews, campaigns, revalidate webhook; 57 unit + 15 e2e pass | S3 storage, image dimensions | |
| 05 | Orders and Payments | stopped (saved) | campaign restock, CART_INVALID, Redis track limiter, SSLCommerz sandbox (validated-only confirmation); unit 69, e2e 35 pass | live sandbox run (needs owner credentials), PAYMENTS.md, .env keys, storefront routing decision | owner credentials |
| 06 | Admin Dashboard | stopped (saved) | backend modules + most screens; e2e 4/5; guide missing | selector fix, unchecked screens, guide | - |
| 07 | Frontend | stopped (saved) | rating-stars payload cut (HTML -15%), header render fix, tests (vitest 147 pass) | build with dead API must be re-verified (conflicts with TL CI fix), (shop) not-found, PERFORMANCE_REPORT, Lighthouse variants | BUG-043 owner approval; BUG-001 upgrade decision |
| 08 | Integration | stopped (saved) | API layer, all storefront flows wired, verified vs real API; 138 unit pass | two docs, success-page browser check, defects in 01/05/07 | - |
| 09 | QA Automation | stopped (saved) | Playwright setup, customer specs, API contract suite (42 pass), rate limits (Redis + in-memory pass), DEFECTS.md (FS-001, FS-002) | full-stack E2E on 4 browsers, regression comparison, final coverage, release recommendation | FS-002 (A03), FS-001 (A07) |
| 10 | DevOps and Security | stopped (saved) | Dockerfiles, compose (verified: stack runs, ready 200), CI, deploy scripts, docs, SECURITY pass 1 | security pass 2 write-up, DEFECTS FS-101..103, seed/test containers, GitHub workflow runs | FS-101 (A08+A01) |

## Snapshot 2026-12-23 10:15 Dhaka (TL)
- Account usage limit reached ~10:00; agents 05 (follow-up), 06, 07, 08, 09, 10 were stopped mid-task with work saved. Limit resets 13:40 Dhaka; TL resumes them then.
- Embedded Postgres had stopped with the previous session; TL restarted it (data intact, all agent DBs UTF8). `kb_integration` recreated UTF8, migrations v3 applied.
- Backend: `tsc` clean; unit 27 suites / 300 tests pass. A01's full e2e run: 135 pass, 4 fail (A04 merge test order-dependence; A09 qa-contract 2; A09 auth-matrix expectations for /orders/:n and /media), 8 skipped.
- Frontend: `tsc` clean; Vitest 16 files / 137 tests pass (95 original + 42 new).
- Open integration items: Prettier formatting of 78 backend files (A04/A05/A06/A09); `backend/.logs/` not git-ignored; A05 campaignId wiring; pg "client already executing a query" deprecation warning in e2e.

## 2026-12-23 ~11:30 Dhaka (TL)
- PR #1 (feature/fullstack-foundation -> main) opened. CI fixes pushed in 2674437 (see SHARED_EDITS.md): typegen before tsc; build-time API outage defers sections to request time; QA suites after a re-seed; QA allowlist; Prettier on 77 backend files.
- On resume, tell A07 (site-header Suspense + fallback, (shop)/layout.tsx), A08 (catalog.ts deferToRequestTime), A09 (routes.ts allowlist, CI QA step), A10 (ci.yml steps) about these edits; all agents: re-read files before editing (Prettier changed formatting).
