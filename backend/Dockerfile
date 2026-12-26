# syntax=docker/dockerfile:1.7
#
# KroyBela API (NestJS 11 + Prisma 7) images. Build context = backend/.
#
#   docker build -t kroybela-api ./backend                       # runtime image (default target)
#   docker build -t kroybela-api-migrate --target migrate ./backend   # one-off migration / seed job image
#
# Migrations are NOT applied on boot. Run them as a separate step before starting a new API version:
#   docker run --rm -e DATABASE_URL=... kroybela-api-migrate                    # prisma migrate deploy
#   docker run --rm -e DATABASE_URL=... kroybela-api-migrate npm run db:seed    # reference data (idempotent seed)
#
# Prisma 7 uses the pg driver adapter at runtime (no query-engine binary in the runtime image). The migrate image
# carries the Prisma CLI and its schema-engine binary, which needs openssl.

ARG NODE_VERSION=24

# ---------- 1. all dependencies (build + migrate tooling) ----------
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# ---------- 2. production dependencies only ----------
FROM node:${NODE_VERSION}-bookworm-slim AS prod-deps
WORKDIR /app
COPY package.json package-lock.json ./
# FS-103: @prisma/client declares the `prisma` CLI as an optional peer dependency, so `--omit=dev` (and `--omit=peer`)
# still installs the CLI and its tooling tree (mysql2, effect, pglite, studio, ...: 4 high npm advisories, none reachable
# at runtime). npm marks exactly that tree `devOptional` in the lockfile; remove those packages after the install.
# `--omit=optional` is NOT used: it would also drop platform binaries such as @node-rs/argon2-linux-x64-gnu.
# The runtime only needs the generated client (compiled into dist/) + the pg driver adapter; the CLI stays in `migrate`.
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --ignore-scripts --no-audit --no-fund \
 && node -e "const fs=require('fs');const p=require('./package-lock.json').packages;let n=0;for(const [k,e] of Object.entries(p)){if(k&&e.devOptional&&fs.existsSync(k)){fs.rmSync(k,{recursive:true,force:true});n++}}console.log('FS-103: removed '+n+' devOptional packages (prisma CLI tree)')" \
 && find node_modules/.bin -xtype l -delete \
 && test ! -e node_modules/prisma

# ---------- 3. build ----------
FROM deps AS build
COPY . .
RUN npx prisma generate && npm run build

# ---------- 4. migrate job image (prisma migrate deploy / seed) ----------
FROM build AS migrate
ENV NODE_ENV=production
# Writable dirs for test runs in this image (docker-compose.test.yml); app files stay root-owned.
RUN mkdir -p /app/uploads /app/.mail /app/coverage /app/.logs \
 && chown node:node /app/uploads /app/.mail /app/coverage /app/.logs
USER node
CMD ["npx", "prisma", "migrate", "deploy"]

# ---------- 5. runtime (default target, keep last) ----------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=4000
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
# Writable runtime directories (uploaded media, file-based mail outbox in non-production). Mount volumes here.
RUN mkdir -p /app/uploads /app/.mail && chown node:node /app/uploads /app/.mail
# The runtime only runs `node`; npm/npx/corepack are not needed and bring their own bundled `tar` (trivy: 22 HIGH CVEs).
# Removing them also shrinks the attack surface. Build and migrate stages keep npm.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "--enable-source-maps", "dist/main.js"]
