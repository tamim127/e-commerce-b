# Full-stack defects (Agent 09, independent verifier)

Statuses: OPEN (found, not fixed) -> FIXED (owner says fixed) -> VERIFIED (A09 re-tested, evidence attached) / REOPENED.
Severity: Critical (data loss, security breach, payment/order corruption, site down), High (core journey broken),
Medium (feature wrong, workaround exists), Low (cosmetic, minor a11y/UX).
Evidence paths are relative to the repo root. The TL routes OPEN items to the owner agent.

| ID | Severity | Owner | Title | Status |
|---|---|---|---|---|
| FS-001 | Low | A07 | Header cart link fails axe `label-content-name-mismatch` (WCAG 2.5.3) when the cart has items | VERIFIED (TL fix, re-tested 2026-12-23) |
| FS-002 | Medium | A03 (A01 helper) | Full backend e2e run (`npm run test:e2e`) fails: users.e2e-spec depends on reference roles that earlier suites truncate | VERIFIED (A09 2026-12-23 17:20: full backend e2e in 2 fixed orders, 145 pass each) |
| FS-003 | Medium | A01 (API server) | Storefront `/api/v1/*` rewrite intermittently answers 500: Next proxy gets ECONNRESET from the API (keep-alive race) | VERIFIED (A09 2026-12-23 17:20: full 4-project run, no `Failed to proxy`) |
| FS-004 | Low | A08 | Wishlist removal made before `/auth/me` resolves is lost; the item comes back after the sign-in merge | VERIFIED (A09 2026-12-23 17:40: regression test, 24/24) |
| FS-006 | Low | A08 | Guest `/account/*` renders the login form inside the account shell: 2 `<h1>` on the page | VERIFIED (A09 2026-12-23 17:40: one level-1 heading, 24/24) |
| FS-007 | Low | A07 | Desktop mega menu opens/stays open over the new page after a category link in the bar is clicked, covering page content until the pointer moves | VERIFIED (A09 2026-12-23 17:40: desktop projects 18/18) |
| FS-008 | Medium | A08 | Cart line lost or duplicated (qty 1 -> 3) when the page changes while "add to cart" is in flight; start-up cart syncs are not serialized | REOPENED (A09 2026-12-23 17:40: duplicate fixed; line still lost 1/24, Firefox) |
| FS-005 | Low | A05 (A01 helmet) | Sandbox payment page does not work in WebKit over plain http: helmet CSP `upgrade-insecure-requests` sends the form POST to https | VERIFIED (A09 2026-12-23 17:20: J-PAY-01/02 pass on webkit, fixme removed) |
| FS-101 | High | A01 (API) + A08 (web) + A10 (docs) | Behind the Next proxy the API loses the client IP: all per-IP rate limits become one site-wide bucket | FIXED (TL/A11 verified on the tunnel; not re-tested by A09) |
| FS-102 | Low | TL | Every `NEXT_DIST_DIR` build appends `.next-*` include lines to `tsconfig.json` | OPEN |
| FS-103 | Low | A10 (A01 informed) | API runtime image contains the `prisma` CLI (peer dependency) and its 4 high npm advisories | FIXED (A10, see entry) |

## FS-001 Header cart link: accessible name does not contain the visible text (WCAG 2.5.3)

- Severity: Low (axe impact "serious"; WCAG 2.1 A 2.5.3 Label in Name). Owner: A07 (`src/components/layout/header-actions.tsx`).
- Found: 2026-12-23, `e2e/a11y/axe.spec.ts` "A11Y checkout with a cart and cart with items", chromium-desktop, demo-mode production build (.next-a09).
- Reproduction: open any product, add it to the cart, open `/cart`, run axe 4.14.1 with tags wcag2a/wcag2aa/wcag21a/wcag21aa.
- Expected: 0 critical/serious violations.
- Actual: `label-content-name-mismatch` on `a[data-testid="cart-link"]`. The link has `aria-label="কার্ট, ১টি পণ্য"` while its visible content is the text "কার্ট" plus the count badge; axe reports the visible label is not part of the accessible name once the badge is present. Not yet checked whether the earlier frontend audit (0 axe violations) scanned with an empty cart; the same scan on `/cart` with an empty cart passes in this suite. Suggested fix: let the accessible name start with exactly the visible text and keep the count in the name, e.g. `aria-label` removed and a visually-hidden `<span>` with ", ১টি পণ্য" added, or check the same for the wishlist link.
- Evidence: `qa-reports/fullstack/evidence/FS-001/` (screenshot, Playwright trace, error-context.md; copied from run 2026-12-23T03-12-30).
- Re-test 2026-12-23 15:00 (A09): VERIFIED. The header cart link's name now starts with the visible text (TL fix). "A11Y checkout with a cart and cart with items" passes on chromium-desktop in full-stack run `qa-reports/fullstack/artifacts/run-2026-12-23T08-58-44-648Z/` (list-output.log, test 17). The chromium-mobile run of that test failed for an unrelated reason (FS-003).

## FS-002 Backend e2e suites are order-dependent: `npm run test:e2e` is red

- Severity: Medium (CI gate for the whole backend e2e suite fails; each suite passes alone). Owner: A03 (`backend/test/users.e2e-spec.ts`), helper option for A01 (`backend/test/helpers`).
- Found: 2026-12-23 09:40, A09 run on a fresh UTF8 DB `kb_test_backend` (migrate deploy + reference seed).
- Reproduction: `cd backend && DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_test_backend npx jest -c test/jest-e2e.config.cjs --runInBand --testPathIgnorePatterns test/qa`.
- Expected: all suites pass in one run (CI runs them together).
- Actual: 5 suites, 86 tests: 81 pass, 5 fail, all in `users.e2e-spec.ts` ("Role 'admin' not found. Run the reference seed first", `role.findUniqueOrThrow` not found). `foundation.e2e-spec.ts` and `a06-admin.e2e-spec.ts` call `truncateAll(t.prisma)` without keeping `roles/permissions/role_permissions`; `users.e2e-spec.ts` keeps them but never re-creates them. `users.e2e-spec.ts` alone: 7/7 pass.
- Suggested fix: suites that need reference data re-seed it in `beforeAll` (e.g. a shared `seedReference(prisma)` helper running `prisma/seed.ts` logic), instead of relying on what earlier suites left.
- Evidence: `qa-reports/fullstack/evidence/FS-002-backend-e2e-full-run.log`.
- Re-test 2026-12-23 14:40 (A09), fresh DB `kb_test_fs002` (migrate deploy + `db:seed`), all suites in one run (`--runInBand`; Redis suites excluded because they use Redis DB 14/15, owned by A03/A01):
  - Run 1: 2 suites failed. `commerce.e2e-spec.ts` did not load (`ClientIpThrottlerGuard is not defined` in `app.module.ts`, A01 was editing it at that moment; it loads now). Because commerce (which calls `seedReference`) did not run, nothing re-created the roles that `foundation.e2e-spec.ts` truncated, and `auth.e2e-spec.ts` "register -> verify -> login -> me -> logout" failed: the new user got `roles: []` instead of `["customer"]`. Same root cause, now in a second suite.
  - Run 2 (same DB, re-seeded): 8 suites passed; 139 passed, 2 skipped (sslcommerz-live without credentials). It passes only because a re-seeding suite (commerce/orders/a06-admin) ran between foundation and auth/users.
  - Root cause unchanged: `foundation.e2e-spec.ts` calls `truncateAll(t.prisma)` without `except` and without `seedReference`; `auth.e2e-spec.ts` and `users.e2e-spec.ts` keep the role tables but never re-create them. Fix: `await seedReference(t.prisma)` (from `../prisma/seed`) in the `beforeAll` of foundation, auth and users, as commerce/orders/a06-admin already do.
  - Evidence: `qa-reports/fullstack/evidence/FS-002/run1-2026-12-23-auth-fail.log`, `qa-reports/fullstack/evidence/FS-002/run2-2026-12-23-all-pass.log`.
- Fix 2026-12-23 (A01), FIXED-PENDING-RETEST: `backend/test/helpers/db.ts` `truncateAll` now re-seeds the system permissions, roles and grants (`ROLES`/`PERMISSIONS` from `prisma/seed.ts`, idempotent add-only upserts) after every truncation (opt-out `{ reseedRoles: false }`), so no suite depends on another. Proof on kb_a01, Redis DB 15, `--runInBand` with a fixed-order test sequencer, two orders: A = a06-admin > commerce > foundation > orders > auth-redis > auth > client-ip > foundation-redis > server-timeouts > sslcommerz-live > users; B = reverse alphabetical (users first, foundation before auth). Both: 11 suites, 10 pass + 1 skipped (sslcommerz-live), 130 pass / 2 skipped / 0 fail. Re-test: `npm run test:e2e` on a fresh DB, any order.

## FS-003 Storefront API proxy answers 500 on ECONNRESET (keep-alive race)

- Severity: Medium (random 500 on any browser call through the `/api/v1/*` rewrite: product lists, cart, checkout; the user sees an error and has to retry). Owner: A01 (`backend/src/main.ts`).
- Found: 2026-12-23 15:10, full-stack run `run-2026-12-23T08-58-44-648Z`, chromium-mobile, `e2e/a11y/axe.spec.ts` "A11Y checkout with a cart and cart with items".
- Reproduction: full-stack suite (API 4109 + production storefront 3209), 3 workers. Intermittent: once in 126 chromium tests.
- Expected: `GET /api/v1/products?pageSize=24&inStock=true` through the storefront returns 200.
- Actual: 500. `web.log`: `Failed to proxy http://localhost:4109/api/v1/products?pageSize=24&inStock=true Error: read ECONNRESET`. The API log has no entry for the request.
- Probable cause: `app.listen(cfg.port)` keeps Node's default `server.keepAliveTimeout` (5 s). The rewrite proxy reuses idle keep-alive sockets; when the API closes an idle socket just as the proxy sends on it, the proxy gets ECONNRESET and answers 500. Suggested fix: after listen, `server.keepAliveTimeout = 65_000; server.headersTimeout = 66_000` (longer than the proxy's idle time). The same matters behind a load balancer. Re-test: full-stack suite, `web.log` must contain no `Failed to proxy`.
- Evidence: `qa-reports/fullstack/evidence/FS-003/` (web.log, error-context.md, screenshot, trace).
- Fix 2026-12-23 (A01), FIXED-PENDING-RETEST: `configureApp` (`backend/src/app.setup.ts` `applyServerTimeouts`) sets `server.keepAliveTimeout = HTTP_KEEP_ALIVE_TIMEOUT_MS` (default 65000) and `server.headersTimeout = HTTP_HEADERS_TIMEOUT_MS` (default 66000; boot fails unless headers > keep-alive); used by `main.ts` and the e2e app. Test `backend/test/server-timeouts.e2e-spec.ts`: values set, and a keep-alive client reuses the SAME socket after 6 s idle (Node's 5 s default would have closed it). Documented in contracts/api-foundation.md section 1 and backend/.env.example. The live demo (kroybela-live, A11) gets it only when its API image is rebuilt. Re-test: full-stack suite, `web.log` without `Failed to proxy`.

## FS-004 Wishlist removal is lost when made before the session is known

- Severity: Low (the item comes back; removing it again works). Owner: A08 (`src/stores/wishlist-store.ts`, `src/stores/session-events.ts`).
- Found: 2026-12-23 15:10, full-stack run `run-2026-12-23T08-58-44-648Z`, chromium-desktop, `e2e/customer/cart-wishlist.spec.ts` J-WISH-01.
- Reproduction: sign in, add a product to the wishlist, load `/wishlist` and click the trash button right away.
- Expected: `GET /api/v1/me/wishlist` no longer has the product.
- Actual: no `DELETE /me/wishlist/:id` is sent (trace has only the earlier PUT); the item stays on the account and reappears on the page. After a page load `isSignedIn()` is false until `/auth/me` resolves, so `pushChange` skips the server; the later "signed-in" event runs `mergeIntoAccount`, which re-reads the server list and restores the item.
- Suggested fix: queue changes made while the session state is unknown (or record removals) and apply them on "signed-in", instead of merging additions only.
- Test note: J-WISH-01 now waits for the page to settle before clicking, so it checks persistence as intended; this defect tracks the race itself.
- Evidence: `qa-reports/fullstack/evidence/FS-004/` (error-context.md, screenshot, trace).
- Fix (A08, 2026-12-23, pending retest): session-events tracks whether the first session check finished (markSessionResolved from the auth store); wishlist changes made before that are kept as the last intent per product and, on "signed-in", removals are sent as DELETE before the merge re-reads the account list (they are also excluded from the merge). Test: production-stores.test.ts "FS-004 ...".

## FS-005 Sandbox payment page fails in WebKit over http (CSP upgrade-insecure-requests)

- Severity: Low (dev/test only: the sandbox provider is disabled in production and production runs on https, where the upgrade is harmless; it blocks Safari-engine testing of the payment journey locally and in CI). Owner: A05 (`backend/src/modules/payments/payments.controller.ts` sandbox page), A01 (`app.setup.ts`, `helmet()` defaults).
- Found: 2026-12-23 15:45, full-stack run `run-2026-12-23T09-18-40-608Z`, webkit, `e2e/customer/checkout.spec.ts` J-PAY-01 and J-PAY-02.
- Reproduction: full-stack suite on http://localhost:3209, webkit project; or open the sandbox page in Safari/WebKit over http and press either button.
- Expected: the form POST goes to `http://localhost:3209/api/v1/payments/sandbox/:id/complete` and the payment becomes PAID/FAILED.
- Actual: WebKit sends the POST to `https://localhost:3209/...` (trace network), which fails; payment stays PENDING. `helmet()` adds `Content-Security-Policy: ... upgrade-insecure-requests` to every API response, including the sandbox HTML page. Chromium and Firefox treat localhost as trustworthy and do not upgrade; WebKit does.
- Suggested fix: the sandbox page sets its own CSP without `upgrade-insecure-requests` (e.g. `res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'")`), or helmet is configured with `upgradeInsecureRequests: null` outside production.
- Tests: J-PAY-01/J-PAY-02 are `test.fixme` on webkit with this id; remove the fixme when fixed. They pass on chromium-desktop, chromium-mobile and firefox.
- Evidence: `qa-reports/fullstack/evidence/FS-005/` (error-context.md, trace with the https POST).

## FS-101 Client IP lost behind the Next proxy: per-IP rate limits become one shared bucket

**TL 2026-12-23: FIXED and verified on the Cloudflare tunnel topology** (D14 API + A08 web forwarding, D15 internal-caller bucket). A11 live check: forged X-Forwarded-For ignored; 401 x5 then 429 across different forged headers. Re-verify behind a production TLS proxy when one exists.

- Severity: High (one client can throttle or lock out every customer: global 120/min, auth 5/min IP+email, contact, track-order). Owners: A01 (API client-IP handling), A08 (server-side calls from Next), A10 (topology docs). Filed by A10 (security pass 2).
- Found: 2026-12-23, code reading (not reproduced at runtime). Also tracked as D-1 in `engineering/SECURITY_REVIEW.md`.
- Cause: browser -> Next rewrite (`/api/v1/*`) -> API. The Next rewrite proxy does not append an `X-Forwarded-For` hop, and server components call the API through `src/lib/api/client.ts`, which forwards only the cookie. The API sees the Next server's address for every request; with `TRUST_PROXY=false` (default) `req.ip` is the same for all clients.
- Expected: each client has its own rate-limit bucket; audit rows and sessions record the real client IP.
- Suggested fix: TLS proxy in front of Next sets/append XFF; API `TRUST_PROXY=1` (one hop) in that topology; A08 forwards the incoming client `x-forwarded-for` on server-side API calls (or those calls get their own limit); consider a runtime proxy route instead of build-time rewrites. Status 2026-12-23: A01 added `backend/src/common/client-ip.ts` (one warning per process when XFF arrives with TRUST_PROXY=false) and a production boot warning (D14); A08 frontend part in progress. Verify at runtime with two clients behind the proxy before closing.

## FS-102 `NEXT_DIST_DIR` builds add `.next-*` lines to `tsconfig.json`

- Severity: Low (working-tree noise; a stray `.next-xxx/types` include can break `tsc` for others once that directory is deleted). Owner: TL (`tsconfig.json`, `next.config.ts`).
- Found: 2026-12-23 by A10 during its `.next-a10` build check.
- Reproduction: `NEXT_DIST_DIR=.next-foo npm run build`, then `git diff tsconfig.json`: Next adds `.next-foo/types/**/*.ts` (and dev types) to `include`.
- Expected: per-agent/CI dist dirs leave `tsconfig.json` unchanged.
- Workaround: remove the added lines after the build (A10 did so for `.next-a10`, see SHARED_EDITS). Possible fix: a generic include pattern (`.next*/types/**/*.ts`) committed once, so Next finds its entry and adds nothing; verify with one build.

## FS-103 API runtime image carries the `prisma` CLI (peer dependency) and its npm advisories

- Severity: Low (4 high npm advisories in the CLI's dependency tree, e.g. mysql2/effect; none reachable at runtime: the runtime never runs the CLI). Owner: A10 (`backend/Dockerfile`); A01 informed.
- Found: 2026-12-23 by A10 (`npm audit` on the runtime dependency set).
- Cause: `@prisma/client` declares `prisma` as a peer dependency, so `npm ci --omit=dev` still installs it in the `prod-deps` stage.
- Fix (A10, 2026-12-23): `prod-deps` stage now runs `npm ci --omit=dev --omit=peer`. The runtime uses only the generated client (compiled into `dist/`) and the pg driver adapter; the CLI stays in the `migrate` image. Verification: see `engineering/status/agent-10.md` (image build, `prisma` absent from runtime `node_modules`, API boot + `/health/ready`).

## FS-006 Guest account pages have two h1 elements

- Severity: Low (a11y/SEO; pages are noindex). Owner: A08 (`src/components/account/account-shell.tsx`).
- Found: 2026-12-23 16:30, regression pipeline crawl (demo build, `qa-reports/fullstack/regression/logs/crawl.json`), rows SEO-003-_account*.
- Reproduction: as a guest open `/account`, `/account/orders`, `/account/profile`, `/account/addresses`.
- Expected: one `<h1>`.
- Actual: 2 `<h1>`: the shell's sr-only "আমার অ্যাকাউন্ট" plus the login form's "স্বাগতম, আবার". `/login` alone has 1.
- Suggested fix: do not render the account shell (or its h1) when the guest sees the sign-in form, or redirect to `/login?next=...` before rendering the shell.
- Fix (A08, 2026-12-23, pending retest): the guest prompt in account-shell.tsx no longer adds an sr-only h1; its title is the only h1 (EmptyState headingLevel=1) while the TL redirect to /login?next= runs. Test: account-shell.test.tsx.

## FS-007 Mega menu stays open over the page after clicking a category in the bar

- Severity: Low (desktop UX; content under the panel, e.g. the product page's "add to cart", is covered until the pointer moves). Owner: A07 (`src/components/layout/main-navigation.tsx`).
- Found: 2026-12-23 16:30, regression pipeline journey (JOURNEY-012..014 desktop, PASS in the baseline -> FAIL now). Mobile journey passes.
- Reproduction: desktop 1440x900, click "ফ্যাশন" in the header category bar and leave the pointer where it is; navigate further with the keyboard/search.
- Expected: the panel closes on navigation (route change) and does not re-open without new pointer movement.
- Actual: category links open the panel on `mouseenter`; nothing closes it on route change, so it opens under the resting pointer and stays over the next pages (screenshot: panel over the product page). The harness's click on "কার্টে যোগ করুন" then times out because the panel intercepts it.
- Suggested fix: close the panel in an effect on `pathname` change and on link click.
- Evidence: `qa-reports/fullstack/evidence/FS-007/` (journey-desktop-product.png, journey.json).
- Fix (A07, 2026-12-23 16:50, fixed-pending-retest): `src/components/layout/main-navigation.tsx`. Root cause: the mouse click focuses the bar link and its `onFocus` opened the panel; a pending hover timer could also fire after navigation. Now a bar-link click closes the panel; `onFocus` opens it only for keyboard focus (`:focus-visible`); a route change closes it and cancels pending opens; after a click or route change, hover does not re-open it until the pointer moves. Escape, outside click, arrow keys in the rail and keyboard opening are unchanged; no class/markup change. Tests: `src/components/layout/main-navigation.test.tsx` (5). Browser check on a demo build (Chrome 1440x900): hover opens, after clicking "ফ্যাশন" the panel stays closed on /category/fashion, re-opens after pointer movement, Escape closes, Tab focus opens, clicking a bar link on a product page leaves it closed. Not deployed to the live demo (A11).

## FS-008 Cart line lost or duplicated when the page changes while "add to cart" is in flight

- Severity: Medium (the cart quantity is wrong, 1 -> 3, or the item disappears; the customer can correct it before paying, but it can lead to a wrong order). Owner: A08 (`src/stores/cart-store.ts`).
- Found: 2026-12-23 16:45, final full-stack run `run-2026-12-23T10-33-47-402Z`: chromium-mobile J-CART-01 (server quantity 3 instead of 2) and firefox "A11Y checkout with a cart" (cart empty on /checkout).
- Reproduction: on a product page click "add to cart" and go to `/cart` before the request finishes (slow network, or quick navigation).
- Expected: the cart has exactly one line with quantity 1.
- Actual: the in-flight `POST /cart/items` is aborted by the navigation (trace status -1; it may or may not have been committed by the API). On the next page the store runs `refreshFromServer` more than once at start-up (persist hydration, session event, visibilitychange); the calls are not serialized through `enqueue`. Each one sees an empty server cart, a cached local line and `server === null` and pushes the line again (trace: 2 `POST /cart/items` from `/cart` within 40 ms -> quantity 3). In the other ordering the first refresh adopts the empty server cart, the local line is dropped and checkout shows "চেকআউট করার মতো পণ্য নেই".
- Suggested fix: run `refreshFromServer` through the same `enqueue` queue (or a single in-flight promise), push cached lines at most once (mark them as pushed), and push with "set quantity" semantics rather than "add".
- Tests: `e2e/support/ui.ts` `addCurrentProductToCart` now waits for the add to finish before the test navigates (a user sees the update); this defect tracks the race.
- Evidence: `qa-reports/fullstack/evidence/FS-008/` (two traces).
- Fix (A08, 2026-12-23, pending retest): refreshFromServer runs through the same queue as the mutations (start-up triggers collapse into one queued sync unless a mutation was queued after it); syncs wait for the persisted cart to load; only lines cached in storage (or kept after expiry) are pushed, once, never lines added in this page view; the push uses set-quantity semantics (corrects with PATCH if the server already held the line). Tests: production-stores.test.ts "FS-008 start-up sync race" (4; 3 of them fail on the old store).
- Fix 2 (A08, 2026-12-23, after the A09 re-open, pending retest): lost-line variant. addItem now writes a persisted journal entry (`pendingAdds[lineId] = intended absolute quantity`, saved with the browser cart) BEFORE sending the POST; it is removed only when a response confirms the add (or the API rejects it with a 4xx). Every sync replays journal entries that no queued mutation of the current page owns: absent line -> add then correct, present with another quantity -> PATCH to the intended quantity ("set, not add"; a committed add is therefore not added again). While unconfirmed, the line stays visible at its intended quantity (adopt merges the journal). Tests: production-stores.test.ts "an add aborted by a page change survives" (request never reached the API / request committed).

## A09 re-test pass 2026-12-23 17:00-17:45

Stack: own full-stack (API 4109 on kb_a09, production storefront 3209). Regression tests for the race defects: `e2e/customer/regressions.spec.ts` (new; each reproduces the original timing, e.g. clicking before the session is known, navigating while add-to-cart is in flight). Run 3 times on all 4 projects, twice: `qa-reports/fullstack/artifacts/run-2026-12-23T11-06-29-467Z/` and the next run folder (list-output.log in each).

- FS-002 VERIFIED. Fresh DB, `--runInBand`, Redis suites excluded (DB 14/15 not A09's), deterministic order via `backend/test/qa/order-sequencer.cjs`: alphabetical (foundation before orders/users) and reverse (users first, foundation before auth). Both: 9 suites pass + 1 skipped, 145 pass / 2 skipped / 0 fail. Evidence `qa-reports/fullstack/evidence/FS-002/fs002-alpha.log`, `fs002-reverse.log`.
- FS-003 VERIFIED. Full 4-project run `run-2026-12-23T10-54-54-026Z`: 0 `Failed to proxy` in `server-logs/web.log`; `server-timeouts.e2e-spec.ts` passed in both FS-002 runs. The original failure was intermittent (1 in 126), so a later run must stay clean too.
- FS-004 VERIFIED. Remove clicked right after `/wishlist` commits; the account list no longer has the item, and it does not come back after 2 s: 24/24.
- FS-005 VERIFIED. J-PAY-01/02 pass on webkit (fixme removed) and on the other 3 projects.
- FS-006 VERIFIED. Guest `/account` and `/account/orders` redirect to `/login?next=...` and expose exactly one level-1 heading: 24/24. The DOM still holds the previous route's hidden guest prompt (`<h1>অ্যাকাউন্টে প্রবেশ করুন</h1>`, not in the accessibility tree), which is how Next keeps the prior route after a client redirect. Server HTML and the accessibility tree are fine. A DOM-only crawler would count 2.
- FS-007 VERIFIED. After hovering and clicking a category in the bar, with the pointer left on the link, `#mega-panel` stays hidden on the category page: chromium-desktop, firefox, webkit 18/18 (skipped on mobile).
- FS-008 REOPENED (lost-line variant). The duplicate (quantity 3) did not reproduce in 24 runs. In 1 of 24 (firefox, first run) the line was lost: the add `POST /cart/items` was aborted by the navigation (status -1) and never reached the API. On `/cart` no push followed (only GETs), and the cart page showed "আপনার কার্ট খালি". Evidence `qa-reports/fullstack/evidence/FS-008/retest/` (trace, error-context). Likely cause for A08 to check: the cached line is not pushed when the aborted add is treated as in flight/owned by the old page, or `cachedLines` misses the line written just before unload.
- Watch item (no defect): J-CAT-04 failed once on webkit in the full run (Enter in the header search did not navigate); 20/20 on the 5x repeat on all projects.
