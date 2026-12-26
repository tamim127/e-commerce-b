#!/bin/sh
# Runs ON the deployment host (called over SSH by .github/workflows/deploy.yml, or by an operator).
#
#   REGISTRY=ghcr.io/acme ENVIRONMENT=staging RUN_MIGRATIONS=true sh ./deploy-host.sh <image-tag>
#
# Steps: pull images -> (pre-migration backup -> prisma migrate deploy) -> roll out api+web -> health check
#        -> on failure: roll the CONTAINERS back to the previous tag (the database is NOT rolled back automatically;
#           see "Rollback" in engineering/DEPLOYMENT_GUIDE.md: migrations must be backward compatible, expand/contract).
# State files in the current directory: .current-tag, .previous-tag, deploy-history.log
set -eu

TAG="${1:?usage: deploy-host.sh <image-tag>}"
: "${REGISTRY:?REGISTRY is required}"
: "${ENVIRONMENT:?ENVIRONMENT is required}"
RUN_MIGRATIONS="${RUN_MIGRATIONS:-true}"
COMPOSE="docker compose -f docker-compose.prod.yml"
export REGISTRY ENVIRONMENT

case "$TAG" in *[!A-Za-z0-9._-]*) echo "invalid tag" >&2; exit 1 ;; esac
for f in api.env migrate.env; do
  [ -f "$f" ] || { echo "missing $f in $(pwd)" >&2; exit 1; }
done

PREV="$(cat .current-tag 2>/dev/null || true)"
log() { echo "$(date -u +%FT%TZ) [$ENVIRONMENT] $*" | tee -a deploy-history.log; }

log "deploy $TAG (previous: ${PREV:-none}, migrations: $RUN_MIGRATIONS)"
IMAGE_TAG="$TAG"; export IMAGE_TAG
$COMPOSE pull api web
if [ "$RUN_MIGRATIONS" = "true" ]; then $COMPOSE --profile migrate pull migrate; fi

if [ "$RUN_MIGRATIONS" = "true" ]; then
  if [ -f backup.env ]; then
    log "pre-migration backup"
    ( set -a; . ./backup.env; set +a; sh ./backup.sh "pre-$TAG" )
  else
    log "WARNING: backup.env missing, skipping pre-migration backup (rely on the provider's PITR)"
  fi
  log "prisma migrate deploy"
  $COMPOSE --profile migrate run --rm migrate
fi

log "rollout api + web"
$COMPOSE up -d --remove-orphans api web

if sh ./healthcheck.sh http://127.0.0.1:3000 http://127.0.0.1:4000; then
  [ -n "$PREV" ] && echo "$PREV" > .previous-tag
  echo "$TAG" > .current-tag
  log "OK $TAG"
  docker image prune -f > /dev/null 2>&1 || true
  exit 0
fi

log "health check FAILED for $TAG"
if [ -n "$PREV" ]; then
  log "rolling containers back to $PREV"
  IMAGE_TAG="$PREV"; export IMAGE_TAG
  $COMPOSE up -d api web
  sh ./healthcheck.sh http://127.0.0.1:3000 http://127.0.0.1:4000 && log "rollback to $PREV healthy" || log "ROLLBACK UNHEALTHY: page the on-call"
fi
exit 1
