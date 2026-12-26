# FIX REPORT

Frontend-only remediation of the 67 bugs in BUG_REPORT.md. Nothing was committed, pushed, deployed or published. Date: 2026-12-22.

## Result

| Classification | Count |
|---|---:|
| FIXED_AND_VERIFIED | 48 |
| BACKEND_DEPENDENT | 4 |
| CLIENT_CONTENT_REQUIRED | 4 |
| EXTERNAL_DEPENDENCY | 1 |
| NEEDS_APPROVAL | 2 |
| UNVERIFIED | 2 |
| BLOCKED | 0 |
| STILL_OPEN | 6 |
| **Total** | **67** |

By priority (FIXED_AND_VERIFIED / not fixed): P1: 0 / 1, P2: 5 / 6, P3: 27 / 7, P4: 16 / 5.

"FIXED_AND_VERIFIED" means the original case was re-run against a production build and the evidence is named in the row. It does not mean the whole product is ready; see FRONTEND_READINESS_REPORT.md for the two release decisions.

**BUG-009 (the only P1) stays open** because every server-facing flow still needs a real backend; the frontend is prepared for it and no longer pretends in production mode.

## Every bug

| ID | Pri | Classification | Original title | What was done / why not |
|---|---|---|---|---|
| BUG-001 | P3 | NEEDS_APPROVAL | eslint 10 violates peer ranges of eslint-config-next's plugins (npm ls exit 1) | Fix means pinning eslint 9 (downgrade of a major dev dependency) or waiting for plugin releases. Not changed. `npm ls` still exits 1; lint itself runs clean. |
| BUG-002 | P3 | FIXED_AND_VERIFIED | Mobile tab bar covers the footer's copyright line at the bottom of every page (375px) | Footer now carries the tab-bar clearance (calc(4.5rem + safe-area)); copyright bottom 448 < tab-bar top 502 at 375x812, 320x568, 390x844 on /, /about, /category. |
| BUG-003 | P2 | FIXED_AND_VERIFIED | First request to an unknown product/category slug returns HTTP 200 (soft-404); only later requests return 404 | src/proxy.ts checks category and product slugs before streaming; 6 cold production servers x 6 requests: unknown slugs return 404 on the very first request, known ones 200. Fails open if the slug list cannot be loaded. |
| BUG-004 | P3 | FIXED_AND_VERIFIED | Max-price filter placeholder is clipped (79px text in 47px field) | Placeholders shortened (সর্বনিম্ন/সর্বোচ্চ) with an explicit range hint; measured text 41px/40px in a 63px field, not clipped. |
| BUG-005 | P2 | FIXED_AND_VERIFIED | Backend and site URLs are hard-coded; no environment configuration; placeholder domain in metadata, sitemap and robots | Site URL from NEXT_PUBLIC_SITE_URL (no invented domain; falls back to http://localhost:3000), canonical/OG/sitemap/robots use it. The real value still has to be supplied (see CLIENT_CONTENT_REQUIRED.md). |
| BUG-006 | P3 | FIXED_AND_VERIFIED | Dev-mode error: params/searchParams accessed outside <Suspense> on /category/[slug] and /product/[slug] | `export const instant = false` on category and product routes with an explanatory comment; isolated dev server logged no blocking-route/Suspense/uncached-data errors on /, /category, /product, /search, /cart. |
| BUG-007 | P3 | FIXED_AND_VERIFIED | Account pages and the order-success page have no <h1> | Account shell and order-success empty state now render exactly one h1; crawl: 0 of 96 successful loads without a single h1 (was 18). |
| BUG-008 | P3 | FIXED_AND_VERIFIED | Flash-sale countdown unit labels are 10px | Countdown labels raised to 12px (text-xs); axe color-contrast clean. |
| BUG-009 | P1 | BACKEND_DEPENDENT | All server-facing flows are simulated: login/register accept anything, contact/newsletter/forgot-password/checkout only fake success | KEPT OPEN. Frontend prepared: every server-facing operation goes through src/services/backend.service.ts; in production mode they throw BackendUnavailableError and the forms show a truthful 'not available yet' message (no fake success). Demo mode still simulates and labels it. Real auth, email and order submission need a backend. |
| BUG-010 | P2 | CLIENT_CONTENT_REQUIRED | Placeholder business details are displayed to users | Placeholder phone/email/address/social links/hours/stats now come from NEXT_PUBLIC_* variables; production mode renders nothing for a missing value (verified: no tel:, mailto:, social links, address or stats). Real values must come from the owner. |
| BUG-011 | P4 | FIXED_AND_VERIFIED | Hero price chip edge touches carousel controls at 1440px | Price chip moved up on large screens; no overlap with carousel controls at 1350/1440 wide. |
| BUG-012 | P4 | FIXED_AND_VERIFIED | /favicon.ico returns 404 | src/app/favicon.ico added (PNG-in-ICO); /favicon.ico returns 200 image/x-icon. |
| BUG-013 | P3 | FIXED_AND_VERIFIED | Small touch/click targets: footer and breadcrumb links 19-23px tall, carousel dots 20px wide | Footer and breadcrumb links padded to >=24px, carousel dots 44px hit area, announcement close 36px; axe WCAG 2.2 target-size reports no violations on 39 scans. |
| BUG-015 | P2 | FIXED_AND_VERIFIED | Hero carousel swipe never fires on touch devices (touch-action: auto -> pointercancel) | touch-pan-y on the hero; CDP touch swipe left advances slide 0->1, swipe right returns to 0, vertical swipe still scrolls the page. Smooth scrolling left enabled. |
| BUG-016 | P3 | FIXED_AND_VERIFIED | 'Enlarge image' lightbox is smaller (352px) than the inline product image (670px) | Lightbox sized to min(100%, 100dvh-6rem): 768x768 dialog vs 576px inline image at 1440. |
| BUG-017 | P3 | FIXED_AND_VERIFIED | Hero CTA is below the fold on 320x568 and fixed chrome takes ~40% of a small phone screen | Hero height steps down on short screens; at 320x568 the CTA ends at 520 of 568px. |
| BUG-018 | P3 | UNVERIFIED | Browser Back does not restore scroll position | Not reproduced after the fixes: on the final production build Back restores scroll (1300 -> 1300) on home and category within ~0.5s, after a brief intermediate jump. No change was made specifically for this, so the original cause is unconfirmed; only Chromium was tested. |
| BUG-019 | P3 | FIXED_AND_VERIFIED | Global 404 page renders without site header/footer/search | not-found.tsx renders SiteHeader and SiteFooter; unknown routes still return 404. |
| BUG-020 | P3 | FIXED_AND_VERIFIED | Desktop category nav has no active-page indicator | MainNavigation sets aria-current=page and an active style (Suspense-wrapped); on /category/fashion the active link reads ফ্যাশন. |
| BUG-021 | P4 | FIXED_AND_VERIFIED | Footer phone/email are plain text, not tel:/mailto: links | Footer phone/email are tel:/mailto: links (demo mode: 1 each; production without values: none). |
| BUG-022 | P4 | FIXED_AND_VERIFIED | Search results page does not show the current query in the search box | Header search shows the current term on /search (via a published-query store, so the header stays static). |
| BUG-023 | P3 | FIXED_AND_VERIFIED | Very long unbroken search term overflows the page horizontally | Query echo and empty-state text wrap anywhere; 300-char unbroken query: scrollWidth 1440 = viewport (was 3666). |
| BUG-024 | P4 | FIXED_AND_VERIFIED | Search suggestions list needs two Escape presses to close | Escape closes the suggestion list in one press (open -> closed). |
| BUG-025 | P4 | FIXED_AND_VERIFIED | Home tabs ignore Home/End keys | Home/End keys select first/last tab. |
| BUG-026 | P4 | FIXED_AND_VERIFIED | 'Clear all' in cart and wishlist runs immediately with no confirmation or undo | Cart and wishlist 'clear all' need a second press ('নিশ্চিত? আবার চাপুন', 4s window): 1 line after first press, 0 after confirm. Address delete was out of the bug's scope and is unchanged. |
| BUG-027 | P4 | FIXED_AND_VERIFIED | Dismissed announcement bar reappears on every reload/page load | Dismissal persists for the session (sessionStorage); stays dismissed after reload. |
| BUG-028 | P4 | FIXED_AND_VERIFIED | Submitting an empty/whitespace search gives no feedback | Empty/whitespace submit focuses the search input. |
| BUG-029 | P3 | FIXED_AND_VERIFIED | Phone validation rejects +880 format, Bengali digits and separators | +880/880, Bengali digits, spaces and hyphens normalised to 01XXXXXXXXX before validation; 10 unit tests; register accepted +8801712345678 in the browser. |
| BUG-030 | P3 | FIXED_AND_VERIFIED | Form fields lack required/aria-required/aria-describedby; some error messages have no id | FormField adds aria-required and aria-describedby (error or hint id); after an invalid submit #email has aria-invalid and an existing #email-error target. |
| BUG-031 | P2 | FIXED_AND_VERIFIED | Seeded demo orders (BP-261201-1001, BP-261210-2044) appear in every browser's order history and track-order | Seeded orders exist only in demo mode. Production build: /account/orders does not show BP-261201-1001. Demo mode still shows them, by design. |
| BUG-032 | P4 | FIXED_AND_VERIFIED | No maximum length on name fields (500 chars accepted) | Name fields capped at 80 characters; register shows 'নামটি অনেক লম্বা' for 200 characters. |
| BUG-033 | P3 | BACKEND_DEPENDENT | No spam/abuse protection on public forms | Spam/abuse protection (rate limiting, CAPTCHA, server validation) needs a server. A client-only measure would be cosmetic, so none was added. |
| BUG-034 | P4 | FIXED_AND_VERIFIED | Latin digit '2' in order-success summary ('পণ্যের সংখ্যা 2 টি') | Order summary uses formatCount; no Latin digit remains outside the order number on the success page. |
| BUG-035 | P3 | FIXED_AND_VERIFIED | One malformed API record discards the whole remote catalogue (mapper not null-safe) | Mapper skips a malformed record (logged) instead of discarding the feed; fixture with 3 broken records of 194 still rendered 35 cards on home. |
| BUG-036 | P2 | STILL_OPEN | API failure/empty feed silently replaced by bundled sample catalogue; no circuit breaker (each uncached request waits up to 8s) | Silent fallback fixed: production never shows sample data; demo logs every fallback (verified for HTTP 500, HTML garbage and a 12s response). NOT fixed: there is still no negative caching/circuit breaker, so each uncached request re-calls a failing feed (10 hits in the fixture run) and waits up to 8s on a slow one. |
| BUG-037 | P2 | UNVERIFIED | (Unverified, intermittent) /category/fashion returned HTTP 404 on freshly started production servers for ~25 minutes, then stopped | Not reproduced: 6 freshly started production servers, 36 requests (category and product, known and unknown), all correct on the first request. The original intermittent 404 had no recorded cause and cannot be confirmed fixed. |
| BUG-038 | P3 | FIXED_AND_VERIFIED | No fallback when product images fail to load | ProductImage swaps in a neutral placeholder on error (including errors before hydration). Fixture with 20 image-less products and an unreachable image URL: no broken images with a src on home, category, search or product. |
| BUG-039 | P4 | NEEDS_APPROVAL | No offline support or message | Offline support means a service worker and cache strategy (new infrastructure and a product decision). Not implemented. |
| BUG-040 | P3 | FIXED_AND_VERIFIED | Malformed percent-encoding returns a plain-text HTTP 500 | Malformed percent-encoding returns 400 instead of 500 for /category/%ZZ and /product/%E0%A4%A. |
| BUG-041 | P3 | FIXED_AND_VERIFIED | Layout shift 0.157 on home under Slow-4G + 4x CPU (mobile) | Root cause found: route skeleton (688px) shorter than the viewport let the footer sit in view, then the streamed page pushed it away; Bengali font swap added reflow. Fixes: skeleton min-h-svh and font display=optional. Desktop CLS shift reproduced in about 15-20% of loads before, 0 of 20 after; throttled mobile (400kbps, 4x CPU) CLS 0.14 -> 0. |
| BUG-042 | P4 | BACKEND_DEPENDENT | Content freshness relies on time only (1h revalidate, 24h stale-while-revalidate); no on-demand invalidation | On-demand invalidation needs a backend event or webhook; time-based revalidation is all a frontend-only build can do. |
| BUG-043 | P4 | STILL_OPEN | Every page loads 10 webfont files (5 weights x 2 subsets) and ~18 route prefetches | Unused weight 300 removed (10 -> 8 font files). Further reduction (variable font, fewer weights, fewer prefetches) is a design decision and was not taken. |
| BUG-044 | P4 | FIXED_AND_VERIFIED | Cart/wishlist do not sync between open tabs | storage events sync cart, wishlist, auth, orders and recently viewed across tabs; tab 2 on /cart showed the item added in tab 1 without reload. |
| BUG-045 | P3 | FIXED_AND_VERIFIED | Image lightbox dialog is taller than a landscape phone viewport (top -4px, bottom 380px of 375px) | Landscape 812x375: dialog spans 32..343 of 375px. |
| BUG-046 | P2 | FIXED_AND_VERIFIED | Hard-coded flash-sale end (2026-12-31) and coupon expiry: sale stays displayed as live at 00:00:00 after it ends; all demo coupons die the same day | Flash sale window comes from env (demo window only in demo mode), timer clears at 0 and hides the section, gate re-checks with the browser clock; 5 unit tests incl. boundary instant and timezones. Coupon seed expiries are demo data and untouched. |
| BUG-047 | P3 | FIXED_AND_VERIFIED | JSON-LD injected with plain JSON.stringify (no '<' escaping) from API-sourced strings | JSON-LD '<' escaped; fixture product titled with a closing script tag and an onerror image: no script execution, JSON-LD still valid JSON, raw tag absent from HTML. |
| BUG-048 | P3 | FIXED_AND_VERIFIED | No security response headers (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy); X-Powered-By exposed | next.config.ts sets nosniff, Referrer-Policy, Permissions-Policy, X-Frame-Options and (production) a CSP; X-Powered-By removed. 0 CSP violations on 8 pages after switching zod to jitless. HSTS/TLS are hosting-level and not set here. |
| BUG-049 | P4 | FIXED_AND_VERIFIED | Search pages share one static title regardless of query | Search results title is per query ('“ঘড়ি” এর ফলাফল / ক্রয়বেলা'). |
| BUG-050 | P3 | FIXED_AND_VERIFIED | 13 routes reuse the site-wide default meta description (home, login, register, forgot-password, account/*, checkout/success) | Every route has its own description; private pages also noindex. |
| BUG-051 | P3 | FIXED_AND_VERIFIED | No canonical URLs and no noindex on private/duplicate pages (cart, checkout, account, wishlist, login, ?sort/?page variants) | Canonical on all 105 loads; noindex,nofollow on /cart, /checkout, /login, /account. |
| BUG-052 | P3 | FIXED_AND_VERIFIED | Open Graph/Twitter tags only on product pages; home, categories and content pages have none | OG/Twitter defaults in the root layout: 0 of 105 loads without og:title (was 90 without). |
| BUG-053 | P4 | FIXED_AND_VERIFIED | Product-card images have empty alt text | Product-card images carry the product name as alt; 0 of 12 empty on /category/fashion. |
| BUG-054 | P3 | FIXED_AND_VERIFIED | Customer PII (phone, address, order history) stays in localStorage after logout | Sign-out clears personal orders and the auth/address record; remaining storage after logout held only the two bundled demo orders. Guest checkout data is not persisted. |
| BUG-055 | P2 | CLIENT_CONTENT_REQUIRED | Storefront catalogue is a public demo feed with prices derived from a placeholder USD→BDT rate of 120 | Catalogue and the USD->BDT rate of 120 are placeholders. Production mode now never shows the demo feed (empty catalogue with a logged error until API_BASE_URL exists), but real products and pricing must come from the owner/backend. |
| BUG-056 | P2 | CLIENT_CONTENT_REQUIRED | Fabricated testimonials and unverified business claims shown as fact | Sample testimonials are demo-only and labelled 'নমুনা মতামত (ডেমো)'; hidden in production (verified). Unverified claims elsewhere (delivery times, return terms, stats) still need the owner's confirmation. |
| BUG-057 | P2 | CLIENT_CONTENT_REQUIRED | Privacy policy, terms and return policy are generated copy that needs legal review | Legal pages are generated copy; they need legal review and the real business details. Not deleted. |
| BUG-058 | P4 | FIXED_AND_VERIFIED | Dead code and redundant dependencies | Removed unused product-section, category-card, ui/badge/card/separator/tabs and the five create-next-app SVGs (no importers; tsc, lint, tests, build pass). Unused npm dependencies were not audited. |
| BUG-059 | P3 | STILL_OPEN | LCP image is lazy-loaded and not prioritised (mobile LCP 3.4s home, 3.2s category, 2.56s product vs 2.5s target) | Improved but target not met. LCP image now eager + fetchPriority high (hero first slide, first card row, product gallery); the old 'lazy LCP image' defect is gone. Mobile Lighthouse LCP is still above 2.5s on home and category (see BEFORE_AFTER_REPORT.md); product page meets it. |
| BUG-060 | P3 | FIXED_AND_VERIFIED | Colour-contrast failures: 11px white text on orange promo badges, .eyebrow promo-400 labels, strikethrough old prices | New promo-700/800/300 tokens, darker secondary text; axe color-contrast: 0 violations on 39 scans (was failing on 6 of 6 sampled pages). |
| BUG-061 | P4 | FIXED_AND_VERIFIED | Heading order: product-card titles are <h3> directly under <h1> on listing pages | Listing cards render h2 under the page h1 (headingLevel prop); footer headings h2; axe heading-order clean. |
| BUG-062 | P4 | STILL_OPEN | ~52-57 KB unused JavaScript and legacy-JS polyfills; single render-blocking stylesheet | Not addressed: ~50 KB unused JS and legacy polyfills come from the framework/bundle; needs browserslist and bundle analysis work. |
| BUG-063 | P3 | FIXED_AND_VERIFIED | Image lightbox does not contain focus (Tab leaves the dialog; page behind not inert; aria-modal absent) | With the lightbox open, 14 Tab presses never reached the page behind it; Escape returns focus to the trigger. aria-modal is still absent (the dialog library marks the rest of the page aria-hidden instead). |
| BUG-064 | P3 | STILL_OPEN | Layout overflows horizontally and clips text when the root font size is 200% (WCAG 1.4.4 proxy) | Partly fixed: timers, sort control, ratings and single-column grids now wrap. At 200% root font on a 375px viewport pages still overflow horizontally (home 412px, product/category 377px; cart and checkout clean). |
| BUG-065 | P3 | FIXED_AND_VERIFIED | Form control borders have ~1.2:1 contrast against the page (WCAG 1.4.11 needs 3:1) | Control borders use #8c867b (about 3.4:1 on white); axe clean. |
| BUG-066 | P3 | BACKEND_DEPENDENT | An order placed as a guest is not linked to the account after the customer logs in | Linking guest orders to an account needs server-side order records and identity. |
| BUG-067 | P4 | STILL_OPEN | No component/E2E/accessibility tests, no CI configuration, no stable test selectors (data-testid) | 15 regression unit tests added (74 total) plus the QA harness in qa-reports/tests; there is still no CI configuration, component/E2E suite or data-testid convention. |
| BUG-068 | P3 | EXTERNAL_DEPENDENCY | No error monitoring, analytics, rollback procedure or deployment documentation; README is the create-next-app template | README rewritten (commands, modes, env, launch checklist). Error monitoring, analytics, rollback and deployment runbooks depend on the hosting and tooling the owner chooses. |


## Found and fixed while fixing (not in the original register)

- **Duplicate `id="site-search"`**: the header renders two search bars with the same id and label target. Each instance now gets a unique id (verified: no duplicate ids on 7 pages).
- **CSP vs zod**: zod's JIT uses `new Function`, which the new CSP blocks (silently on every form page). Zod now runs in `jitless` mode (`src/lib/zod.ts`); 0 CSP violations on 8 pages.
- **Deprecated `interest-cohort` Permissions-Policy token** logged a console warning on every page; removed.
- **Production build failed with an empty catalogue** (Cache Components requires at least one static param); a sentinel param now resolves to the not-found page.
- **Hero images and other product images without fallback** (cart, wishlist, account, search suggestions, mega menu) now use the same fallback component.
- **Stale QA selectors**: journey/backnav/seo scripts looked for card titles as h3 and the last <main>; updated to match the h2 cards and the retained-route DOM. These were test fixes, not app fixes.

## Files changed in fix mode

New: `.env.example`, `src/proxy.ts`, `src/app/api/product-slugs/route.ts`, `src/app/favicon.ico`, `src/config/{app-mode,demo,promotions}.ts`, `src/lib/{flash-sale,zod}.ts`, `src/services/{backend,promotions}.service.ts`, `src/stores/{sync-tabs,search-query}.ts`, `src/hooks/use-confirm-click.ts`, `src/components/{forms/form-error,home/flash-sale-gate,shared/product-image,search/search-query-publisher}.tsx`, `tests/{flash-sale,regression}.test.ts`.

Modified (grouped): layout shell and footer, header/search/navigation/announcement bar, hero carousel, product gallery/card/listing, filter panel, forms and all auth/contact/checkout/account forms, cart and wishlist views, stores (auth, orders, cart, wishlist, recently viewed), catalogue service and DummyJSON mapper, SITE_CONFIG, global CSS tokens, root layout and metadata, private-page metadata, `next.config.ts`, `eslint.config.mjs`, `.gitignore`, `README.md`.

Removed (no importers): `home/product-section.tsx`, `shared/category-card.tsx`, `ui/{badge,card,separator,tabs}.tsx`, five template SVGs in `public/`.

## Verification gates (final build)

| Gate | Result |
|---|---|
| `tsc --noEmit` | clean |
| `eslint` (whole project; qa-reports excluded by config) | 0 errors, 0 warnings |
| `vitest run` | 74/74 (59 original + 5 flash-sale + 10 regression) |
| `next build` (demo) | exit 0, 209 sitemap URLs |
| `next build` (NEXT_PUBLIC_APP_MODE=production, empty catalogue) | exit 0 |

## Not done / limits

- The 26-phase, 2,780-instance original run was **not** re-executed in full. Re-verification was done with the original crawl, responsive sweep, axe, Lighthouse, journey and cross-browser scripts plus targeted scripts (details in RETEST_REPORT.md).
- ESLint for `qa-reports/**` is excluded through `eslint.config.mjs` (the QA scripts are CommonJS tooling with their own package.json); the project-wide rules stay on for `src/` and `tests/`.
