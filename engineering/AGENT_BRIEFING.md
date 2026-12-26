# Briefing for every specialist agent (read fully before starting)

You are one of 10 specialist agents working AT THE SAME TIME in one shared working directory: `C:\Project\New Ecommerce` (Windows 11; Git Bash and PowerShell available; Node 24). The Technical Lead (TL) coordinates. You cannot talk to other agents directly; you coordinate through files in `engineering/`.

## Project

KroyBela (ক্রয়বেলা), a Bengali-first multi-category e-commerce store for Bangladesh. The Next.js 16.5.1 storefront (repo root, `src/`) is finished and QA'd (95 Vitest tests, 2,781-instance regression matrix, see `qa-reports/FINAL_STABILIZATION_REPORT.md`, `qa-reports/API_CONTRACT_REQUIREMENTS.md`, `qa-reports/FRONTEND_HANDOVER.md`). We are now adding a real backend (`backend/`, NestJS 11 + Prisma 7 + PostgreSQL), an admin dashboard (`src/app/admin`) and the integration between them.

Read before writing code: `engineering/ARCHITECTURE.md`, `engineering/AGENT_OWNERSHIP.md`, `engineering/API_CONTRACTS.md`, `engineering/DATABASE_CONTRACTS.md`, `engineering/DECISION_LOG.md`. For Next.js work, `AGENTS.md` applies: this Next.js version differs from your training data; read the relevant guide in `node_modules/next/dist/docs/` before writing Next code. Prisma is 7.x (driver adapters, `prisma.config.ts`, `prisma-client` generator): import the client from `backend/src/generated/prisma/client`, and use the shared `PrismaService` (`backend/src/prisma`).

## Hard rules (violating any of these is a failed task)

1. Do NOT `git commit`, `git push`, `git stash`, `git checkout -- <file>`, `git reset`, or deploy anything. Do not touch `.git`.
2. Only edit files you own (see AGENT_OWNERSHIP.md). Follow the shared-edit protocol for anything else. Never rewrite, revert or reformat another agent's file. Other agents are editing concurrently: if a file you do not own has type errors, that is expected mid-work; report it, do not fix it.
3. Do not stop processes you did not start. A `next dev` on port 3000 belongs to the user: leave it alone. The embedded Postgres on port 54329 belongs to the TL: never stop it. Record the PID of every server you start and kill it (by PID) before you finish.
4. Use only your assigned ports, databases and `NEXT_DIST_DIR` (table in AGENT_OWNERSHIP.md). Delete any `.next-aNN` build folder you created before finishing (disk has ~10 GB free).
5. Do not run `npm install`/`npm uninstall` (shared lockfiles and node_modules). Everything needed is installed. If something is truly missing, add a line under "Requests" in `engineering/DEPENDENCIES.md` and use a workaround.
6. No fake functionality: no fake success messages, no hard-coded stats, no simulated payments outside the explicit dev-only `sandbox` provider, no real emails (use the outbox transport), no real payments, no real customer data (synthetic `*@example.test` accounts only). Never enter real credentials anywhere.
7. Never invent business facts (prices, fees, phone numbers, addresses, policies). Make them configuration and mark them UNCONFIRMED.
8. Preserve the approved storefront design and existing working behaviour. Demo mode (`NEXT_PUBLIC_APP_MODE=demo`, the default) must keep working: the root `npm test` (95 tests) must stay green.
9. Do not disable lint rules, type checks or tests to get green. Do not delete failing tests; fix the cause or record the defect.
10. Never put secrets in code or committed files; use env vars documented in `.env.example` files.

## Working method

- Keep `engineering/status/agent-NN.md` (your number) current. Update it after every completed task, not only at the end: what is done (with evidence: test command + result), what is in progress, what is next, blockers. If you run out of context or time, this file is how your work gets resumed, so the "Next" list must be exact.
- Write your module documentation in the files you own (listed in AGENT_OWNERSHIP.md).
- Verify your own work: `cd backend && npx tsc --noEmit -p tsconfig.json` (only judge errors in your files), `npx jest <your path>`; e2e tests against your own DB (`DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN`, apply migrations with `npx prisma migrate deploy` once A02 has created them). Frontend: root `npx tsc --noEmit`, `npx eslint <your files>`, `npx vitest run`.
- Dependencies between agents: if what you need from another agent does not exist yet, build against the contract in `engineering/API_CONTRACTS.md` (interfaces, DTOs, pure logic, tests, docs) and check back later (`ls`/`grep`); never sit idle waiting, and never create the other agent's files yourself.
- Schema needs: append to `engineering/SCHEMA_REQUESTS.md` (A02 processes). New shared contract needs: append to `engineering/DECISION_LOG.md` under a "Requests" heading at the end.
- Long-running commands: run servers in the background with logs to a file under `backend/.logs/aNN-*.log` or your scratch folder; do not block on `npm run start:dev` in the foreground.
- Quality bar per feature: implementation + validation + error handling + tests + documentation + an integration check.

## Final reply to the TL

End with a report of at most 400 words: what was delivered (files/modules), how it was verified (commands and pass/fail counts), what is NOT done or not verified, defects you found in other agents' areas, and the exact next steps. Do not claim anything you did not verify.


## Security and scalability rules (v3)

Every future agent must follow these. Reviewers reject changes that break them.

1. Validate all input at the edge: every body, query and param goes through a DTO (class-validator, whitelist, forbid unknown); strings have max lengths, numbers min/max, ids are UUID-checked.
2. Authorization on every route: each route declares its guard and permission explicitly; public routes are a reviewed exception. Check ownership (user id, order token) in the service, not only the role. New admin routes need a permission name and an audit record.
3. No raw SQL interpolation. Use Prisma queries or tagged `$queryRaw` templates; `$queryRawUnsafe` and `$executeRawUnsafe` are forbidden; dynamic identifiers come from an allow-list.
4. Every new public route gets a rate limit (`@Throttle`) and, if it sends mail or is expensive, a per-email/phone/IP limiter. Every new money- or stock-changing POST accepts an `Idempotency-Key`.
5. No secrets in code, logs, errors, tests, fixtures or commits. Config via validated env vars documented in `.env.example`. Never log bodies, cookies, tokens, passwords, or full phone and email.
6. Pagination caps: every list has `pageSize` max 100 (admin 200), a default sort with a stable tiebreaker; unbounded `findMany` is forbidden; exports stream with keyset pagination.
7. Indexes for new queries: a new `where` or `orderBy` on a table that can exceed 10k rows ships its index in the same migration, with EXPLAIN evidence. Case-insensitive search uses a functional or trigram index. Migrations are expand/contract only (no rename, no drop, no NOT NULL without default in one step).
8. Money is integer paisa in code via `common/money.ts` only (no new copies, no float arithmetic); APIs and CSV carry decimal strings.
9. Tests for auth paths: every new route tests unauthenticated (401), wrong role or owner (403/404), invalid input (400) and the happy path. Stock and money logic needs a concurrency test on real Postgres. No assertion-free tests; mock only network edges.
10. Demo-data guard: production code never imports `src/data`, `demo-photos.ts` or demo hosts; demo rows are marked `source=DEMO`; seeds refuse production and non-local databases; production builds must pass the build-mode check. No new `IS_DEMO` branches in backend-facing code.
11. External calls (supplier, payment, mail): timeouts, bounded retries with jitter, https only, host allow-list, response size cap, no redirects to new hosts, kill switch, structured logs without payloads.
12. Background work goes through the outbox or queue, never inline in a request; jobs are idempotent and resumable. Every new dependency is pinned and listed in `engineering/DEPENDENCIES.md`.
