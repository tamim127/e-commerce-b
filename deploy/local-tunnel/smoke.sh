#!/usr/bin/env bash
# Smoke test for the live demo (Agent 11). Read-only except ONE guest COD order with a synthetic *@example.test customer.
#   bash deploy/local-tunnel/smoke.sh http://127.0.0.1:3390
#   bash deploy/local-tunnel/smoke.sh https://<words>.trycloudflare.com
# Needs curl and node (for JSON parsing). Prints status codes and the order number; never prints secrets.
set -euo pipefail
BASE="${1:?usage: smoke.sh <base url>}"
BASE="${BASE%/}"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
JAR="$TMP/cookies"
fail=0
check() { # name expected actual
  if [ "$2" = "$3" ]; then echo "PASS $1 ($3)"; else echo "FAIL $1 (expected $2, got $3)"; fail=1; fi
}
code() { curl -s -o "$TMP/body" -w '%{http_code}' --max-time 60 "$@"; }
json() { node -e "const j=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));const f=new Function('j','return ('+process.argv[2]+')');const v=f(j);process.stdout.write(v===undefined||v===null?'':typeof v==='object'?JSON.stringify(v):String(v))" "$TMP/body" "$1"; }

check "GET /" 200 "$(code "$BASE/")"
check "GET /api/v1/products" 200 "$(code "$BASE/api/v1/products?pageSize=24")"
# First product with an in-stock variant (or no variants).
PICK="$(json '(j.items||j.data).map(p=>({p,v:(p.variants||[]).find(v=>v.inStock!==false&&(v.stock===undefined||v.stock>0))})).find(x=>x.p.inStock!==false&&(!(x.p.variants||[]).length||x.v))')"
SLUG="$(node -e "const x=JSON.parse(process.argv[1]);process.stdout.write(x.p.slug)" "$PICK")"
PID="$(node -e "const x=JSON.parse(process.argv[1]);process.stdout.write(x.p.id)" "$PICK")"
VID="$(node -e "const x=JSON.parse(process.argv[1]);process.stdout.write(x.v?x.v.id:'')" "$PICK")"
echo "     product: $SLUG"
check "GET /product/<slug>" 200 "$(code "$BASE/product/$SLUG")"
check "GET /admin/login" 200 "$(code "$BASE/admin/login")"

H=(-H "Origin: $BASE" -H "Content-Type: application/json" -b "$JAR" -c "$JAR")
if [ -n "$VID" ]; then ITEM="{\"productId\":\"$PID\",\"variantId\":\"$VID\",\"quantity\":1}"; else ITEM="{\"productId\":\"$PID\",\"quantity\":1}"; fi
check "POST /api/v1/cart/items" 200 "$(code -X POST "${H[@]}" --data "$ITEM" "$BASE/api/v1/cart/items")"
check "GET /api/v1/shipping/methods" 200 "$(code "$BASE/api/v1/shipping/methods")"
SHIP="$(json '(j.data||j)[0].code')"
check "POST /api/v1/checkout/quote" 200 "$(code -X POST "${H[@]}" --data "{\"shippingMethodId\":\"$SHIP\",\"shippingAddress\":{\"division\":\"ঢাকা\",\"district\":\"ঢাকা\"}}" "$BASE/api/v1/checkout/quote")"
TOTAL="$(json '(j.data||j).total')"
KEY="smoke-$(date +%s)-$RANDOM"
ORDER="{\"customer\":{\"fullName\":\"Smoke Test\",\"phone\":\"01700000099\",\"email\":\"smoke-$RANDOM@example.test\"},\"shippingAddress\":{\"fullName\":\"Smoke Test\",\"phone\":\"01700000099\",\"division\":\"ঢাকা\",\"district\":\"ঢাকা\",\"upazila\":\"ধানমন্ডি\",\"addressLine\":\"Test address 1 (synthetic)\",\"postalCode\":\"1205\"},\"shippingMethodId\":\"$SHIP\",\"paymentMethod\":\"cod\",\"note\":\"automated smoke test order\",\"expectedTotal\":$TOTAL}"
check "POST /api/v1/orders (guest COD)" 201 "$(code -X POST "${H[@]}" -H "Idempotency-Key: $KEY" --data "$ORDER" "$BASE/api/v1/orders")"
NUM="$(json '(j.data||j).orderNumber')"; STATUS="$(json '(j.data||j).status')"; PAY="$(json '(j.data||j).paymentMethod')"
TOKEN="$(json '(j.data||j).accessToken')"
echo "     order: $NUM status=$STATUS payment=$PAY total=$TOTAL"
check "order status" CONFIRMED "$STATUS"
check "GET /api/v1/orders/<n> with X-Order-Token" 200 "$(code -H "X-Order-Token: $TOKEN" "$BASE/api/v1/orders/$NUM")"
check "GET /checkout/success page" 200 "$(code "$BASE/checkout/success?order=$NUM")"
# CSRF: a cross-site POST with a foreign Origin must be refused.
check "POST with foreign Origin refused" 403 "$(code -X POST -H "Origin: https://evil.example" -H "Content-Type: application/json" --data "$ITEM" "$BASE/api/v1/cart/items")"
exit $fail
