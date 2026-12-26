const fs = require("fs"), path = require("path"); const { bugs, C, R } = require("./reports-fix.cjs"); const W = (f, t) => fs.writeFileSync(path.join(R, f), t);
const ids = Object.keys(bugs).sort(); const cls = (id) => C[id][0]; const groups = {}; for (const id of ids) (groups[cls(id)] ||= []).push(id);
const count = (k) => (groups[k] || []).length; const total = ids.length;
const lhB = require("../logs/lighthouse-summary-BEFORE.json"), lhA = require("../logs/lighthouse-summary-AFTER.json");
const cb = require("../logs/crawl-initial.json"), ca = require("../logs/crawl-after.json");
const sum = (L) => ({ loads: L.length, s200: L.filter((x) => x.status === 200).length, s404: L.filter((x) => x.status === 404).length, console: L.reduce((n, x) => n + (x.console || []).length, 0), pageErr: L.reduce((n, x) => n + (x.pageerrors || []).length, 0), overflow: L.filter((x) => x.scrollW > x.clientW || (x.overflowEls || []).length).length, noH1: L.filter((x) => x.status === 200 && x.h1 !== 1).length, noCanon: L.filter((x) => !x.canonical).length, noOg: L.filter((x) => !x.og?.[0]).length, brokenImg: L.reduce((n, x) => n + (x.brokenImgs || []).length, 0), noAlt: L.reduce((n, x) => n + (x.noAlt || 0), 0) });
const sb = sum(cb), sa = sum(ca);
const priOrder = ["P1", "P2", "P3", "P4"]; const byPri = (p, k) => ids.filter((i) => bugs[i].pri === p && cls(i) === k).length;
const open = ids.filter((i) => cls(i) !== "FIXED_AND_VERIFIED");
const table = (list, cols) => "| " + cols.join(" | ") + " |\n|" + cols.map(() => "---").join("|") + "|\n" + list.join("\n") + "\n";
const lhRows = Object.keys(lhA).map((k) => { const x = lhB[k].median, y = lhA[k].median; return `| ${k} | ${x.perf} -> ${y.perf} | ${x.a11y} -> ${y.a11y} | ${x.bp} -> ${y.bp} | ${x.seo} -> ${y.seo} | ${(x.lcp / 1000).toFixed(2)} -> ${(y.lcp / 1000).toFixed(2)} s | ${x.cls} -> ${y.cls} | ${x.tbt} -> ${y.tbt} ms |`; });
const lhTable = table(lhRows, ["Page / form factor", "Performance", "Accessibility", "Best practices", "SEO", "LCP", "CLS", "TBT"]);

W("FIX_REPORT.md", `# FIX REPORT

Frontend-only remediation of the 67 bugs in BUG_REPORT.md. Nothing was committed, pushed, deployed or published. Date: 2026-12-22.

## Result

| Classification | Count |
|---|---:|
${["FIXED_AND_VERIFIED", "BACKEND_DEPENDENT", "CLIENT_CONTENT_REQUIRED", "EXTERNAL_DEPENDENCY", "NEEDS_APPROVAL", "UNVERIFIED", "BLOCKED", "STILL_OPEN"].map((k) => `| ${k} | ${count(k)} |`).join("\n")}
| **Total** | **${total}** |

By priority (FIXED_AND_VERIFIED / not fixed): ${priOrder.map((p) => `${p}: ${byPri(p, "FIXED_AND_VERIFIED")} / ${ids.filter((i) => bugs[i].pri === p).length - byPri(p, "FIXED_AND_VERIFIED")}`).join(", ")}.

"FIXED_AND_VERIFIED" means the original case was re-run against a production build and the evidence is named in the row. It does not mean the whole product is ready; see FRONTEND_READINESS_REPORT.md for the two release decisions.

**BUG-009 (the only P1) stays open** because every server-facing flow still needs a real backend; the frontend is prepared for it and no longer pretends in production mode.

## Every bug

${table(ids.map((i) => `| ${i} | ${bugs[i].pri} | ${C[i][0]} | ${bugs[i].title.replace(/\|/g, "/")} | ${C[i][1].replace(/\|/g, "/")} |`), ["ID", "Pri", "Classification", "Original title", "What was done / why not"])}

## Found and fixed while fixing (not in the original register)

- **Duplicate \`id="site-search"\`**: the header renders two search bars with the same id and label target. Each instance now gets a unique id (verified: no duplicate ids on 7 pages).
- **CSP vs zod**: zod's JIT uses \`new Function\`, which the new CSP blocks (silently on every form page). Zod now runs in \`jitless\` mode (\`src/lib/zod.ts\`); 0 CSP violations on 8 pages.
- **Deprecated \`interest-cohort\` Permissions-Policy token** logged a console warning on every page; removed.
- **Production build failed with an empty catalogue** (Cache Components requires at least one static param); a sentinel param now resolves to the not-found page.
- **Hero images and other product images without fallback** (cart, wishlist, account, search suggestions, mega menu) now use the same fallback component.
- **Stale QA selectors**: journey/backnav/seo scripts looked for card titles as h3 and the last <main>; updated to match the h2 cards and the retained-route DOM. These were test fixes, not app fixes.

## Files changed in fix mode

New: \`.env.example\`, \`src/proxy.ts\`, \`src/app/api/product-slugs/route.ts\`, \`src/app/favicon.ico\`, \`src/config/{app-mode,demo,promotions}.ts\`, \`src/lib/{flash-sale,zod}.ts\`, \`src/services/{backend,promotions}.service.ts\`, \`src/stores/{sync-tabs,search-query}.ts\`, \`src/hooks/use-confirm-click.ts\`, \`src/components/{forms/form-error,home/flash-sale-gate,shared/product-image,search/search-query-publisher}.tsx\`, \`tests/{flash-sale,regression}.test.ts\`.

Modified (grouped): layout shell and footer, header/search/navigation/announcement bar, hero carousel, product gallery/card/listing, filter panel, forms and all auth/contact/checkout/account forms, cart and wishlist views, stores (auth, orders, cart, wishlist, recently viewed), catalogue service and DummyJSON mapper, SITE_CONFIG, global CSS tokens, root layout and metadata, private-page metadata, \`next.config.ts\`, \`eslint.config.mjs\`, \`.gitignore\`, \`README.md\`.

Removed (no importers): \`home/product-section.tsx\`, \`shared/category-card.tsx\`, \`ui/{badge,card,separator,tabs}.tsx\`, five template SVGs in \`public/\`.

## Verification gates (final build)

| Gate | Result |
|---|---|
| \`tsc --noEmit\` | clean |
| \`eslint\` (whole project; qa-reports excluded by config) | 0 errors, 0 warnings |
| \`vitest run\` | 74/74 (59 original + 5 flash-sale + 10 regression) |
| \`next build\` (demo) | exit 0, 209 sitemap URLs |
| \`next build\` (NEXT_PUBLIC_APP_MODE=production, empty catalogue) | exit 0 |

## Not done / limits

- The 26-phase, 2,780-instance original run was **not** re-executed in full. Re-verification was done with the original crawl, responsive sweep, axe, Lighthouse, journey and cross-browser scripts plus targeted scripts (details in RETEST_REPORT.md).
- ESLint for \`qa-reports/**\` is excluded through \`eslint.config.mjs\` (the QA scripts are CommonJS tooling with their own package.json); the project-wide rules stay on for \`src/\` and \`tests/\`.
`);

W("RETEST_REPORT.md", `# RETEST REPORT

Target: production build on http://localhost:3100 (\`next build\` + \`next start\`), Windows 11, Chrome 159 / Playwright 1.63 unless noted. Isolated dev servers (own \`distDir\`) for the fixture runs.

## What was re-run

| Area | How | Result |
|---|---|---|
| Route crawl (original 105 loads: 35 routes x 375/768/1440) | \`crawl.cjs\` vs \`crawl-initial.json\` | ${sa.loads} loads, 0 load errors, ${sa.s200} x 200 / ${sa.s404} x 404 (identical to before). Missing/duplicate h1: ${sb.noH1} -> ${sa.noH1}. No canonical: ${sb.noCanon} -> ${sa.noCanon}. No og:title: ${sb.noOg} -> ${sa.noOg}. Horizontal overflow: ${sb.overflow} -> ${sa.overflow}. Page errors: ${sb.pageErr} -> ${sa.pageErr}. Console messages: ${sb.console} -> ${sa.console} (all are the browser's own "404" line for the 9 intentional 404 loads). |
| Responsive sweep (19 viewports x 13 pages = 247 cells, 15 breakpoint edges x 3 = 45, 15 landscape) | \`resp-sweep.cjs\` | 0 cells with horizontal overflow, clipped text or off-screen elements, before and after (the original sweep also had 0; it did not measure the issues fixed here). Tab bar present on the same pages as before. |
| Accessibility (axe 4, tags wcag2a/aa, 21a/aa, 22aa, best-practice) | 13 pages x 375/768/1440 = 39 scans | **0 violations** (before: color-contrast, heading-order, and others). Automated only; this is not a WCAG conformance claim. |
| Lighthouse (3 runs/page, medians) | \`lh.mjs\`, mobile and desktop | see BEFORE_AFTER_REPORT.md |
| Cross-browser | \`xbrowser.cjs\` on Playwright Chromium, Chrome, Edge, Firefox, WebKit | ran to completion on all five. Per-browser pass/fail was not re-tabulated. |
| User journeys | \`journey.cjs\` desktop + mobile | 20 of 22 steps pass; J-011 (select variant) is N/A because the live catalogue has no variant products (variants are unit-tested). Order placed, order number shown. J-017: new guest order is not in history (BUG-066, backend). |
| Security headers + CSP | curl, \`csp.cjs\` | headers present; 0 CSP violations on 8 pages |
| Touch / lightbox / layout fixes | \`retest-a.cjs\`, \`a11y-focus.cjs\`, \`verify-small*.cjs\`, \`spot.cjs\`, \`f200.cjs\`, \`longq.cjs\` | per-bug evidence in FIX_REPORT.md |
| Production mode | separate production-mode build, \`prodmode.cjs\` | no seeded orders, no testimonials, no placeholder contact data or stats, no sample catalogue, login shows service-unavailable instead of succeeding |
| Cold starts (BUG-037) | 6 fresh servers x 6 requests | no soft-404, no intermittent 404 |
| Layout shift | 20 loads in a Lighthouse-like Chrome, 400kbps/4x-CPU mobile run | desktop shift 0/20 (was ~15-20%); throttled mobile CLS 0.14 -> 0 |

## Fixture scenarios (previously BLOCKED tests)

Local mock feed + isolated \`next dev\` per scenario via \`DEMO_FEED_URL\` and \`NEXT_DIST_DIR\` (test-only variables, ignored in production mode). Mobile 390x844 plus the home, a category, search and a product page.

| Fixture | Result |
|---|---|
| 300-character product title | no horizontal overflow; product page renders and title wraps |
| Product images missing / unreachable URL | no broken image with a src; placeholder shown (2 srcless decorative <img> remain on home) |
| Empty catalogue | all pages 200; empty states on search and category; no crash |
| Single product | pages render; category shows the empty state for categories without products |
| 1,000 synthetic products | pages render; 230 products in /category/fashion |
| Missing/null fields in 7 records + a null record | 3 records skipped and logged, rest of the catalogue rendered |
| Every product out of stock | pages render (purchase-button behaviour for sold-out items not separately asserted) |
| API HTTP 500, HTML garbage, 12s response | demo mode falls back to sample data and logs every failure; production never shows sample data. Failing feed is re-called per request (see BUG-036) |
| Product title with closing-script and onerror payload | no script runs, JSON-LD stays valid |
| Variants | still unit-tested only; no browser fixture was built |

## Not re-run (honest scope)

- The full original 26-phase protocol and its 2,780-instance result store.
- Safari on a real device, real screen readers, real touch hardware (CDP touch events only).
- Lighthouse on pages other than home, one category, one product.
- Scroll restoration in Firefox/WebKit.
- A load/soak test beyond the 1,000-product fixture.

## Regressions caught by the retest and fixed

CLS 0.84 intermittently on desktop home (skeleton shorter than viewport; traced via CDP layout-shift sources) and CLS 0.14 on throttled mobile (font swap); CSP blocking zod; duplicate search ids; production build failing with an empty catalogue; \`Date.now()\` in a cached component making a section stream late.
`);

W("BEFORE_AFTER_REPORT.md", `# BEFORE / AFTER

## Lighthouse (median of 3 runs; production build; mobile = simulated slow 4G + 4x CPU, desktop = 10 Mbps / no CPU throttle)

${lhTable}
Targets from the brief: mobile 90+, desktop 95+, A11y/BP/SEO 95+, LCP <= 2.5s, CLS <= 0.1.

- **Met:** accessibility, best practices, SEO and CLS on all six; desktop performance and LCP on all three; mobile product page (98, 2.34s).
- **Not met:** mobile home and mobile category performance (83 and 88) and LCP (4.6s and 3.9s). These two numbers did not improve. Run-to-run spread on this machine is large for the same build (home mobile runs 73/83/93 in the final session; the five measurement sessions I took ranged 82-93 for home and 86-99 for category), so I do not claim a regression or an improvement; I claim the target is not reliably met. The remaining cost is image weight and hydration on a slow-4G profile, not a missing priority hint.

## Crawl (105 loads)

${table([["Loads", sb.loads, sa.loads], ["HTTP 200 / 404", `${sb.s200} / ${sb.s404}`, `${sa.s200} / ${sa.s404}`], ["Loads without exactly one h1", sb.noH1, sa.noH1], ["Loads without canonical", sb.noCanon, sa.noCanon], ["Loads without og:title", sb.noOg, sa.noOg], ["Horizontal overflow", sb.overflow, sa.overflow], ["Broken images", sb.brokenImg, sa.brokenImg], ["Images without alt attribute", sb.noAlt, sa.noAlt]].map((r) => `| ${r.join(" | ")} |`), ["Metric", "Before", "After"])}
## Accessibility (axe, 39 scans)

Before: color-contrast, heading-order and other violations on most pages (ACCESSIBILITY_REPORT.md). After: 0 violations.

## Screenshots

Before-fix screenshots of the crawled routes were overwritten when the crawl was re-run into the same folder, so a true visual before/after pair exists only where noted. Available after-fix captures (in \`screenshots/\`): \`after-footer-bottom-375.png\`, \`after-hero-320x568.png\`, and the full set of 375/1440 route captures from the latest crawl (\`375x812-*.png\`, \`1440x900-*.png\`). The original behaviour is documented by the measured values in BUG_REPORT.md (for example footer copyright covered by the tab bar, 352px lightbox, 79px text in a 47px field), not by retained images. \`resp-lightbox-375.png\` and \`resp-lightbox-1440.png\` are from the original audit.
`);

W("BACKEND_REQUIREMENTS.md", `# BACKEND REQUIREMENTS

What the frontend now expects. All calls are isolated in \`src/services/backend.service.ts\` (forms) and \`src/services/catalog.service.ts\` (catalogue). In production mode each function throws \`BackendUnavailableError\` until real code replaces it, and the UI says so.

## Bugs that stay open because of the backend

${table(["BUG-009", "BUG-033", "BUG-042", "BUG-066"].map((i) => `| ${i} | ${bugs[i].pri} | ${bugs[i].title.replace(/\|/g, "/")} | OPEN |`), ["ID", "Pri", "Title", "Status"])}
BUG-009 is the release blocker for Decision B.

## Interfaces to implement

| Frontend function | Needed behaviour |
|---|---|
| \`loginRequest\`, \`registerRequest\`, \`passwordResetRequest\` | Real accounts, password hashing, sessions (httpOnly cookies), rate limiting, email verification and reset mail. The frontend must stop storing the user record in localStorage once sessions exist. |
| \`contactRequest\`, \`newsletterRequest\` | Persist/forward messages; consent record for newsletter; spam protection (BUG-033). |
| \`orderRequest\`, \`trackOrderRequest\` | Server-created orders with server-side price/stock/coupon validation and server-generated order numbers; tracking by order number + phone with throttling; link guest orders to an account on login (BUG-066). |
| Payments | Not implemented anywhere. Cash on delivery is the only method and is labelled demo. Card/mobile-wallet methods need a gateway integration and server-side confirmation; the frontend must never mark a payment verified by itself. |
| Catalogue \`GET {API_BASE_URL}/products\` | \`{ products: Product[]; reviews?: Review[] }\` shaped like \`src/types\`. Prices already in BDT. Stock and availability per product. Response within 8s. |
| \`/api/product-slugs\` consumer (proxy) | The proxy builds its slug list from the catalogue; a webhook or tag-based revalidation (\`revalidateTag\`) should refresh catalogue and slug list when products change (BUG-042). |
| Security | CSRF protection for state-changing calls, CORS limited to the site origin (the CSP \`connect-src\` is \`'self'\` and must be widened to the API origin), HSTS at the edge. |
| Operations | Error monitoring, analytics with consent, backups and rollback (BUG-068). |

## Environment variables

\`NEXT_PUBLIC_APP_MODE=production\`, \`NEXT_PUBLIC_SITE_URL\`, \`API_BASE_URL\`; see \`.env.example\`.

## Contract tests to write once the API exists

Empty catalogue, malformed record, 500, timeout (frontend already tolerates and logs these), unknown order, expired session, validation error shape (field-level messages the forms can map to \`setError\`).
`);

W("CLIENT_CONTENT_REQUIRED.md", `# CLIENT CONTENT REQUIRED

Nothing here was invented. In production mode, anything not supplied is **omitted** rather than replaced with placeholder text. In demo mode the placeholders remain, clearly fake.

## Bugs waiting on the owner

${table(["BUG-005", "BUG-010", "BUG-055", "BUG-056", "BUG-057"].map((i) => `| ${i} | ${bugs[i].pri} | ${bugs[i].title.replace(/\|/g, "/")} |`), ["ID", "Pri", "Title"])}
## Replacement checklist

| Item | Where it is set | Owner action |
|---|---|---|
| Public site URL | \`NEXT_PUBLIC_SITE_URL\` | set to the real domain before building (canonical, sitemap, robots, Open Graph) |
| Phone, email, address, support hours | \`NEXT_PUBLIC_SUPPORT_PHONE/EMAIL/ADDRESS/HOURS\` | supply real values; shown on footer, contact page, mobile menu, trust bar, legal pages, product help line |
| Pickup store name | \`NEXT_PUBLIC_PICKUP_STORE\` | supply, or remove the store-pickup option |
| Facebook / Instagram / YouTube | \`NEXT_PUBLIC_FACEBOOK_URL\` etc. | supply real profile URLs; links are hidden when empty |
| About-page figures | \`SITE_CONFIG.stats\` (empty in production) | add only figures the business can support |
| Flash-sale window | \`NEXT_PUBLIC_FLASH_SALE_START/END\` | ISO dates with +06:00; section stays hidden otherwise |
| Delivery times, delivery charges, free-shipping threshold, return period, coupon rules | \`src/lib/checkout.ts\`, \`src/data/\`, legal pages | confirm each against real operations |
| USD->BDT rate (120) and the DummyJSON feed | \`src/services/remote/dummyjson.ts\` | replace with real products and BDT prices from the backend |
| Product names/descriptions in Bengali | \`src/data/product-names-bn.ts\`, \`product-descriptions-bn.ts\` | machine-assisted translations of demo data; replace with the owner's catalogue |
| Customer reviews | demo feed | real reviews only, with moderation (backend) |
| Testimonials | \`src/config/demo.ts\` (demo only) | add real, consented testimonials if wanted |
| Logo, brand imagery, footer background | \`public/brand/\` | confirm licence/ownership of the footer image and any generated product art |
| Privacy policy, terms, return policy | \`src/components/static/legal-page.tsx\` and pages | have a lawyer review and fill in business name, registration, grievance contact |
| Trade licence / VAT / company name in footer | not present | add if legally required |
`);

W("FRONTEND_READINESS_REPORT.md", `# FRONTEND READINESS REPORT

## Decision A: is the frontend ready for backend integration?

**YES, with conditions.** Server-facing work is isolated behind two service modules with explicit contracts (BACKEND_REQUIREMENTS.md); demo and production behaviour are separated by one switch; forms handle failure with visible, accessible errors; type-check, lint, 74 unit tests and both build modes pass; accessibility automation, crawl and responsive sweep are clean.

Conditions: (1) wire the catalogue and the seven backend operations; (2) widen the CSP \`connect-src\` to the API origin; (3) run the full 26-phase protocol against the integrated build, because only a targeted subset was re-run here.

## Decision B: is it ready for the public (real customers, accounts, orders, payments)?

**NO.**

Blocking:
1. **BUG-009 (P1, open):** no real authentication, order submission, email or payment. In production mode these now fail honestly, which is correct but means the store cannot take an order.
2. **Business content** (CLIENT_CONTENT_REQUIRED.md): no real catalogue or prices, no real contact details, unreviewed legal pages, unverified delivery/return claims.
3. **Open items that affect users:** mobile LCP above target on home and category (BUG-059), no failing-feed circuit breaker (BUG-036), horizontal overflow at 200% text size on some pages (BUG-064).

Non-blocking but open: BUG-001, 018 (unverified), 033, 037 (unverified), 039, 042, 043, 062, 066, 067, 068.

## Honest caveats

- Two bugs are marked UNVERIFIED, not fixed: BUG-018 stopped reproducing without a targeted change; BUG-037 never reproduced under controlled cold starts.
- The security headers and CSP are tested against the local production server; hosting (CDN, HSTS, TLS) can change them.
- Automated accessibility checks cannot establish WCAG conformance; a manual screen-reader and keyboard review is still needed.
- The demo checkout and sample orders remain in demo mode on purpose and are labelled.
`);

W("UPDATED_FINAL_QA_REPORT.md", `# UPDATED FINAL QA REPORT

Supersedes the release call in FINAL_QA_REPORT.md (original decision: **NO-GO**, 67 bugs, 367 failed tests). Date: 2026-12-22.

## Bug status

- Original: 67 bugs (P0 0, P1 1, P2 11, P3 34, P4 21).
- Now: ${count("FIXED_AND_VERIFIED")} fixed and verified, ${count("BACKEND_DEPENDENT")} backend-dependent, ${count("CLIENT_CONTENT_REQUIRED")} client-content, ${count("EXTERNAL_DEPENDENCY")} external-dependency, ${count("NEEDS_APPROVAL")} needing approval, ${count("UNVERIFIED")} unverified, ${count("STILL_OPEN")} still open, 0 blocked.
- Open P1: BUG-009. Open or not-fixed P2: ${ids.filter((i) => bugs[i].pri === "P2" && cls(i) !== "FIXED_AND_VERIFIED").map((i) => i + " (" + cls(i) + ")").join(", ")}.

${table(open.map((i) => `| ${i} | ${bugs[i].pri} | ${cls(i)} | ${bugs[i].title.replace(/\|/g, "/")} |`), ["ID", "Pri", "Classification", "Title"])}
## Release decisions

- **A. Frontend ready for backend integration:** YES, with conditions (FRONTEND_READINESS_REPORT.md).
- **B. Ready for public production use:** NO (BUG-009 and missing business content).

## Gates

tsc clean; eslint 0/0; vitest 74/74; demo and production builds exit 0; axe 0 violations (39 scans); crawl 105 loads without error; responsive sweep 0 flagged cells; CSP 0 violations (8 pages); Lighthouse a11y/BP/SEO 100 on all six pages, desktop performance 99-100.

## What is still unmeasured

The original 2,780-instance matrix was not re-run in full; the checks listed above and in RETEST_REPORT.md were. Mobile home/category LCP remains above target.

Supporting documents: FIX_REPORT.md, RETEST_REPORT.md, BEFORE_AFTER_REPORT.md, BACKEND_REQUIREMENTS.md, CLIENT_CONTENT_REQUIRED.md, FRONTEND_READINESS_REPORT.md.
`);

W("FIX_PROGRESS.md", `# FIX PROGRESS

Final state, 2026-12-22. Fix mode, frontend only; nothing committed or deployed.

| Phase | Status |
|---|---|
| 01 Responsive / mobile layout | done, verified |
| 02 Touch and interaction | done, verified (CDP touch events) |
| 03 Navigation (404, active state, scroll restoration, BUG-037) | done; BUG-018 and BUG-037 UNVERIFIED |
| 04 Performance | done; mobile home/category LCP target not met (BUG-059 STILL_OPEN) |
| 05 Accessibility | done; axe 0 violations |
| 06 SEO | done; no invented domain (env-driven) |
| 07 Error handling and data integrity | done; BUG-036 residual (no circuit breaker) |
| 08 Demo data and business content | done; content owner items listed |
| 09 Flash sale / dates | done, unit tested |
| 10 Frontend auth and forms | done; real auth is BUG-009 (open) |
| 11 Cart / order / checkout | done; no simulated payment verification |
| 12 Security headers and privacy | done; hosting-level items documented |
| 13 Code quality | done; ESLint boundary for qa-reports |
| 14 Remaining bugs classified | done: ${total}/${total} |
| 15 Blocked-test fixtures | done (variants still unit-only) |
| 16 Full retest | targeted subset + original crawl/sweep/axe/Lighthouse/journey/cross-browser; not the whole 26-phase matrix |
| 17 Deliverables | done |

Classification totals: ${["FIXED_AND_VERIFIED", "BACKEND_DEPENDENT", "CLIENT_CONTENT_REQUIRED", "EXTERNAL_DEPENDENCY", "NEEDS_APPROVAL", "UNVERIFIED", "STILL_OPEN"].map((k) => `${k} ${count(k)}`).join(", ")}.

Per-bug detail: FIX_REPORT.md. Evidence: RETEST_REPORT.md.

## Leftovers to be aware of

- A \`next dev\` process on port 3000 that I did not start was left running (stopping it was denied).
- \`.next-fx-*\` fixture build folders may remain in the project root if a fixture run was interrupted; they are git-ignored (\`/.next-*/\`).
`);
console.log(Object.fromEntries(Object.entries(groups).map(([k, v]) => [k, v.length])), "total", total);
