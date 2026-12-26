# Release QA 2026-12-24 (feature/fullstack-foundation @ 39a661b)

**Verdict: GO** (three bugs fixed and verified; open items are owner decisions). Nothing pushed or deployed.

| Check | Result |
|---|---|
| Frontend tsc / eslint / Vitest | pass / pass / 371 passed, 1 skipped |
| Backend tsc / eslint / jest unit | pass / pass / 497 passed, 2 skipped |
| Backend prettier | passes on committed LF content; local failure is CRLF checkout only |
| CI journeys (chromium desktop+mobile, incl. sale.spec) | 103 passed, 9 skipped (by design), 0 failed, 0 flaky (final run; one earlier flake was bug 2) |
| Axe step | 19 passed |
| Checkout J-CHK-01/02 x15 per project | 60/60 |
| Staging, cold web (1440, 375, 320) | 169/169 |
| Staging after web restart | 169/169 |

## Bugs (all fixed, with tests)
1. Cart showed compare-at ৳১,৪০০ / "৪৫%" while product page and /sale show ৳১,১০০ / 30%. Fixed in 24e01df (`src/lib/api/mappers.ts:532`, `src/components/cart/cart-line-item.tsx:44`).
2. After an order was placed, checkout still sent `POST /checkout/quote` for the emptied cart (422 + console error). Fixed in a34f7d1 + 39a661b (`src/components/checkout/checkout-view.tsx:173-174`).
3. CI never ran SALE-05 (axe on the sale banner). Fixed in 45b5a31 (`.github/workflows/ci.yml:257`).

## Countdown / strips
- Empty seconds cell: a mid-animation capture. In 24 timed captures the digit is always present. It is faint only in the first ~100 ms of each tick (`qa-reports/release/countdown/`).
- Strips: both close buttons work, header links are never covered, no overflow at 320 px. They are crowded, though: 194 px above the hero at 320x640, and the hero CTA sits behind the tab bar. Design decision.

## Open (not changed)
- The best-coupon auto-apply stacks BAJAR10 on top of the 30% sale.
- Mobile product pages have no cart link (only the post-add toast).
- `start.ps1 -Local` API refuses to start: COOKIE_SECURE=false and a localhost APP_URL are rejected.
- Live runs from `C:\Project\kb-rollback` without read_only, WEB_WORKERS or DB_POOL. The deploy adds them (staged here OK).
- CI runs sale.spec in parallel with the checkout specs, which risks PRICE_CHANGED flakes.
- The success page opens about 190 px scrolled down.

## Not tested
- Data newer than the 12-23 unencrypted dump.
- SSLCommerz.
- The real tunnel/TLS path.
- Admin login.
- Firefox and WebKit.
- The backend-e2e and docker CI jobs.

Screenshots: `qa-reports/release/` (PNGs gitignored).
