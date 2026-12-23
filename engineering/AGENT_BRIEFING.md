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
