# Dependencies

## Installed by TL (backend/package.json, 2026-12-23)
NestJS 11.2.15 (common, core, platform-express, testing), @nestjs/config 4.0.4, @nestjs/swagger 11.4.8, @nestjs/terminus 11.1.1, @nestjs/throttler 6.8.0, Prisma 7.10.1 (+ @prisma/adapter-pg, pg 8.23), class-validator 0.15, class-transformer 0.5, helmet 9, cookie-parser 1.4, nestjs-pino 5.3 + pino, @node-rs/argon2 2.2.2 (argon2id, prebuilt binaries, no node-gyp), Jest 30 + ts-jest, supertest 7.3, tsx, prettier 3.10, typescript-eslint 8.77 (ESLint 9 in backend), embedded-postgres 17.12 (dev/test DB without Docker; wrapper is tagged beta, Postgres itself is 17.x stable).

Why Nest 11 and not 12: 12.x is newer but 11.x is the established line the team (and agents) know; no feature we need is 12-only. Revisit after launch.

## Frontend (root package.json) unchanged so far.

## Requests (append: date | agent | package@version | purpose | dev/prod)

## Installed by TL 2026-12-23 (user asked for Redis)
- backend: ioredis 6.2.0, @nest-lab/throttler-storage-redis 1.2.0 (shared rate-limit store). Local Redis: Docker container `kb-redis` on 127.0.0.1:6379 (TL-owned, started from Docker Desktop).
