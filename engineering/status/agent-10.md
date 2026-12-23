# Agent 10 status (DevOps, CI/CD, security) - resume pass DONE (2026-12-23)

Resources: no containers, servers or volumes of A10 running/left. Compose projects used: `kroybela-a10` (stack + seed,
ports 4110/54331, `down -v` of its own volumes only) and `kroybela-a10-test` (tmpfs, `down -v`). `kroybela_pgdata` /
`kroybela_uploads` (earlier local run) still exist: owner decides (`docker compose down -v` deletes them).
Images (local only, never pushed): `kroybela-api:local` (537 MB, FS-103 fix), `kroybela-api-migrate:local` (1.26 GB),
`kroybela-web:local` (427 MB, from the earlier run, not rebuilt).

## Done in this pass (with evidence)
1. DEFECTS.md: filed FS-101 High (A01+A08, D14/D15 in progress), FS-102 Low (TL), FS-103 Low (A10, FIXED). Logged in SHARED_EDITS.
2. FS-103 fix in `backend/Dockerfile` prod-deps: `--omit=peer` tried first: NO effect (prisma is an optional peer, lockfile
   flag `devOptional`). Final fix: after `npm ci --omit=dev`, delete the lockfile's `devOptional` packages (121: prisma CLI,
   mysql2, effect, pglite, studio, typescript...), drop dangling `.bin` links, `test ! -e node_modules/prisma`.
   `--omit=optional` deliberately not used (would drop `@node-rs/argon2-linux-*`).
   Evidence: build OK; runtime 858 MB -> 537 MB, node_modules 395 -> 155 MB; `@prisma/client`, `@prisma/adapter-pg`, `pg`,
   `@node-rs/argon2` (+linux binaries), `ioredis` resolve; uid 1000; API container healthy, `/health/ready` db up + redis up.
3. SECURITY_REVIEW.md pass 2 written: findings table (FS-101, D-2..D-5 status, FS-102/103, P2-1..P2-4), D14/D15 section,
   sandbox page `Referrer-Policy: strict-origin` (was no-referrer -> `Origin: null` -> CSRF reject) and sandbox refused in
   production, SSLCommerz validation notes, verified-OK list, open-before-launch list.
4. Docker seed profile: `docker compose -p kroybela-a10 up -d --no-build db redis migrate api` then
   `--profile seed run --rm seed` (throwaway SEED_* from the shell): seed ok (24 perms, 5 roles, 3 shipping, 17 settings),
   seed-dev ok (24 products, 56 variants, 72 reviews, 3 coupons, 5 accounts); 2nd run idempotent (newReviews=0);
   `GET /api/v1/products` 200; staff login 200.
   Containerised tests: `docker-compose.test.yml` rewritten to mirror the CI backend-e2e job (migrate, drift check, seed x2,
   unit, test:db, e2e, re-seed ref+dev, A09 QA suites; per-run generated passwords; `src/data` mounted ro;
   REDIS_TEST_URL / A03_TEST_REDIS_URL pointed at redis-test). Run 1 found that the Redis e2e suites default to
   127.0.0.1:6379 (2 suites failed, Jest then hung on open handles; stopped). Run 2:
   `docker compose -p kroybela-a10-test -f docker-compose.test.yml up --no-build --abort-on-container-exit --exit-code-from api-e2e`
   = exit 0: unit 33 suites / 351 pass (2 skipped); test:db 25/25; e2e 9 suites / 124 pass (2 skipped; FS-002 order issue
   no longer reproduces); QA 2 suites / 42 pass (4 skipped, rate-limit opt-in).
5. SSLCommerz names confirmed against code (`sslcommerz.provider.ts`): SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD,
   SSLCOMMERZ_SANDBOX, PAYMENT_CALLBACK_BASE_URL (+ SSLCOMMERZ_ALLOW_LIVE, live 2nd switch; not passed by compose).
   ENVIRONMENT_VARIABLES.md updated (ALLOW_LIVE row; callback has no APP_URL fallback). `backend/.env.example` (A05/A01)
   did not yet contain the SSLCommerz block at the time of the check: A05 to add.
   Root `.env.example`: new compose section (ports, POSTGRES_*, SEED_*, SSLCOMMERZ_*, PAYMENT_CALLBACK_BASE_URL,
   THROTTLE_INTERNAL_LIMIT) + note that compose uses NEXT_PUBLIC_APP_MODE from .env (set production).
6. D15 (TL request): INTERNAL_API_SECRET (api + web, same value, empty default, runtime only) and THROTTLE_INTERNAL_LIMIT
   (default 3000) in docker-compose.yml; prod compose comments (api.env / web.env, never literal); root .env.example;
   ENVIRONMENT_VARIABLES.md; DEPLOYMENT_GUIDE (D14 confirmed: TLS proxy appends XFF, TRUST_PROXY=1, rotation note);
   SECURITY_REVIEW D14/D15 section.
7. Workflows: actionlint unavailable (`npx actionlint`: no npm executable; Docker image not pulled). js-yaml parse OK
   (ci.yml, deploy.yml, dependabot.yml); scripted checks of `needs`, step shape, `steps.<id>` refs OK; manual review:
   no logic error found; hardening note P2-4 (deploy.yml interpolates admin-set `vars.*` in `run:`; move to `env:`).
   Workflows not changed. Compose configs: `docker compose config -q` OK for docker-compose.yml (+test, seed profiles) and
   docker-compose.test.yml; prod compose interpolates with REGISTRY/IMAGE_TAG/ENVIRONMENT set and stops only on the
   missing host env files (expected).
8. CI_CD_DOCUMENTATION.md: image table + FS-103 note + Docker Desktop evidence. docker-compose.yml status comment updated.

## Left / for others
- A05: add the SSLCommerz block (empty values) to `backend/.env.example`.
- A08: D15 web part (send X-Internal-Caller only from server code; strip caller-supplied header) and FS-101 XFF forwarding;
  then a runtime two-client check before closing FS-101.
- TL: FS-102 (tsconfig include pattern); decide on P2-4; owner decides on `kroybela_pgdata`/`kroybela_uploads`.
- Not run: GitHub workflows themselves (no push), web image rebuild, actionlint.
