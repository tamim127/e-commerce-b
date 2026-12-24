# syntax=docker/dockerfile:1.7
#
# KroyBela storefront + admin (Next.js 16) production image.
#
# Build (context = repo root; backend/ is excluded by .dockerignore):
#   docker build -t kroybela-web \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://shop.example.test \
#     --build-arg NEXT_PUBLIC_APP_MODE=production \
#     --build-arg API_INTERNAL_URL=http://api:4000 .
#
# Build-time vs runtime:
#   - NEXT_PUBLIC_* values are inlined into the client bundle by `next build`; changing them needs a rebuild.
#   - next.config.ts `rewrites()` (the /api/v1 and /media proxy to the API) is evaluated during `next build` and stored
#     in the routes manifest, so API_INTERNAL_URL must be passed as a build argument. It is ALSO set at runtime for
#     server components that call the API directly.
#   - Secrets are never build arguments. The web app has no server-side secret today; anything secret must be
#     injected at runtime by the platform.
#
# The container entrypoint (start.sh -> scripts/web-cluster.mjs) runs WEB_WORKERS Next processes (default: as many as the
# container memory allows, max 2) behind PORT; each gets a V8 heap cap of WEB_WORKER_HEAP_MB (default 384).
#
# Standalone output is opt-in via the NEXT_OUTPUT=standalone build arg (default here). Works either way:
#   - standalone present: the runtime image contains only the traced files and runs `node server.js`.
#   - standalone absent:  the runtime image contains production node_modules (dev deps pruned) and runs `next start`.

ARG NODE_VERSION=24

# ---------- 1. dependencies (cached on the lockfile) ----------
FROM node:${NODE_VERSION}-bookworm-slim AS deps
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 \
    NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund

# ---------- 2. build ----------
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_MODE=production
ARG API_INTERNAL_URL
ARG NEXT_PUBLIC_ERROR_REPORT_URL=""
ARG NEXT_PUBLIC_SUPPORT_PHONE=""
ARG NEXT_PUBLIC_SUPPORT_EMAIL=""
ARG NEXT_PUBLIC_SUPPORT_HOURS=""
ARG NEXT_PUBLIC_ADDRESS=""
ARG NEXT_PUBLIC_PICKUP_STORE=""
ARG NEXT_PUBLIC_FACEBOOK_URL=""
ARG NEXT_PUBLIC_INSTAGRAM_URL=""
ARG NEXT_PUBLIC_YOUTUBE_URL=""
# next.config.ts enables `output: "standalone"` only when NEXT_OUTPUT=standalone (opt-in, TL). Set "" to build the
# default output; the assemble step below handles both.
ARG NEXT_OUTPUT=standalone
ENV NEXT_OUTPUT=${NEXT_OUTPUT} \
    NEXT_PUBLIC_SITE_URL=${NEXT_PUBLIC_SITE_URL} \
    NEXT_PUBLIC_APP_MODE=${NEXT_PUBLIC_APP_MODE} \
    API_INTERNAL_URL=${API_INTERNAL_URL} \
    NEXT_PUBLIC_ERROR_REPORT_URL=${NEXT_PUBLIC_ERROR_REPORT_URL} \
    NEXT_PUBLIC_SUPPORT_PHONE=${NEXT_PUBLIC_SUPPORT_PHONE} \
    NEXT_PUBLIC_SUPPORT_EMAIL=${NEXT_PUBLIC_SUPPORT_EMAIL} \
    NEXT_PUBLIC_SUPPORT_HOURS=${NEXT_PUBLIC_SUPPORT_HOURS} \
    NEXT_PUBLIC_ADDRESS=${NEXT_PUBLIC_ADDRESS} \
    NEXT_PUBLIC_PICKUP_STORE=${NEXT_PUBLIC_PICKUP_STORE} \
    NEXT_PUBLIC_FACEBOOK_URL=${NEXT_PUBLIC_FACEBOOK_URL} \
    NEXT_PUBLIC_INSTAGRAM_URL=${NEXT_PUBLIC_INSTAGRAM_URL} \
    NEXT_PUBLIC_YOUTUBE_URL=${NEXT_PUBLIC_YOUTUBE_URL}
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build
# Assemble the runtime file set in /out, whichever output mode the config uses.
RUN set -eu; \
    mkdir -p /out; \
    if [ -f .next/standalone/server.js ]; then \
      echo "standalone output detected"; \
      cp -a .next/standalone/. /out/; \
      rm -f /out/.env /out/.env.production; \
      mkdir -p /out/.next; cp -a .next/static /out/.next/static; \
      cp -a public /out/public; \
    else \
      echo "no standalone output: using next start with production dependencies"; \
      npm prune --omit=dev --no-audit --no-fund; \
      cp -a package.json next.config.ts .next public node_modules /out/; \
      rm -rf /out/.next/cache; \
    fi; \
    cp scripts/web-cluster.mjs scripts/web-cluster-lib.mjs scripts/web-microcache.cjs /out/; \
    printf '#!/bin/sh\nset -e\n# N Next workers behind one port (WEB_WORKERS, WEB_WORKER_HEAP_MB); falls back to next start when there is no server.js\nexec node /app/web-cluster.mjs\n' > /out/start.sh; \
    chmod 0555 /out/start.sh

# ---------- 3. runtime ----------
FROM node:${NODE_VERSION}-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# Files are owned by root and read-only for the app user. Writable for the app user, and nothing else:
#   .next/cache               image optimizer + fetch cache
#   .next/server/route-cache  pages Next regenerates at request time (ISR / revalidateTag). Without it every regenerated
#                             page failed to save (ENOENT/EACCES) and visitors kept getting the build-time copy.
# With a read-only root filesystem, mount a tmpfs on both (deploy/local-tunnel/compose.yml, deploy/docker-compose.prod.yml).
COPY --from=build /out ./
RUN mkdir -p .next/cache .next/server/route-cache && chown -R node:node .next/cache .next/server/route-cache
# The runtime only runs `node`; npm/npx/corepack are not needed and bring their own bundled `tar` (trivy: 22 HIGH CVEs).
# Removing them also shrinks the attack surface. Build and migrate stages keep npm.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
USER node
EXPOSE 3000
# robots.txt is a cheap dynamic route that exercises the Next server without touching the API.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/robots.txt').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["/app/start.sh"]
