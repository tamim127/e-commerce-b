#!/bin/sh
# Health verification for a running KroyBela stack. POSIX sh + curl. Exit 0 = healthy, 1 = unhealthy.
#
#   deploy/healthcheck.sh <web_url> [api_url]
#     web_url  storefront origin, e.g. https://shop.example.test or http://127.0.0.1:3000
#     api_url  optional API origin reachable from where this runs, e.g. http://127.0.0.1:4000
#              (the API health endpoints are not exposed through the public site, only the /api/v1 and /media rewrites)
#
# Env: HEALTH_RETRIES (default 20), HEALTH_DELAY (seconds, default 3), HEALTH_TIMEOUT (seconds per request, default 5)
#
# Checks:
#   web  GET /            -> 2xx (home page renders; in production mode this calls the API server-side)
#   web  GET /robots.txt  -> 2xx
#   web  security headers present on / (X-Content-Type-Options, Referrer-Policy, Content-Security-Policy over https)
#   api  GET /health       -> 200 (liveness)
#   api  GET /health/ready -> 200 (database reachable)
set -eu

WEB_URL="${1:?usage: healthcheck.sh <web_url> [api_url]}"
API_URL="${2:-}"
RETRIES="${HEALTH_RETRIES:-20}"
DELAY="${HEALTH_DELAY:-3}"
TIMEOUT="${HEALTH_TIMEOUT:-5}"
WEB_URL="${WEB_URL%/}"
API_URL="${API_URL%/}"

status() { curl -s -o /dev/null -w '%{http_code}' --max-time "$TIMEOUT" "$1" 2>/dev/null || echo 000; }

wait_ok() {
  url="$1"; i=1
  while [ "$i" -le "$RETRIES" ]; do
    code="$(status "$url")"
    case "$code" in 2??) echo "ok   $code $url"; return 0 ;; esac
    echo "wait $code $url ($i/$RETRIES)"
    i=$((i + 1)); sleep "$DELAY"
  done
  echo "FAIL $url"; return 1
}

fail=0
if [ -n "$API_URL" ]; then
  wait_ok "$API_URL/health" || fail=1
  wait_ok "$API_URL/health/ready" || fail=1
fi
wait_ok "$WEB_URL/" || fail=1
wait_ok "$WEB_URL/robots.txt" || fail=1

headers="$(curl -s -D - -o /dev/null --max-time "$TIMEOUT" "$WEB_URL/" 2>/dev/null | tr -d '\r' | tr 'A-Z' 'a-z')"
for h in x-content-type-options referrer-policy x-frame-options; do
  echo "$headers" | grep -q "^$h:" || { echo "FAIL missing header $h"; fail=1; }
done
case "$WEB_URL" in
  https://*)
    echo "$headers" | grep -q '^content-security-policy:' || { echo "FAIL missing Content-Security-Policy"; fail=1; }
    echo "$headers" | grep -q '^strict-transport-security:' || echo "WARN no Strict-Transport-Security (set it at the TLS proxy/CDN)"
    ;;
esac

if [ "$fail" -ne 0 ]; then echo "UNHEALTHY"; exit 1; fi
echo "HEALTHY"
