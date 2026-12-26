# BUG REPORT

Generated 2026-12-21T12:54:02.944Z. 67 bugs, classified per Phase 24. Evidence paths are relative to `qa-reports/`.
Environment for all unless stated: local production build (`next build` + `next start -p 3100`), Windows 11, Chrome 159, Playwright 1.63. "Reproduction frequency" is deterministic unless noted.

## Summary
| Priority | Decision | Count |
|---|---|---:|
| P0 Critical | BLOCK | 0 |
| P1 High | BLOCK | 1 |
| P2 Medium | REVIEW | 11 |
| P3 Low | DEFER | 34 |
| P4 Enhancement | FUTURE | 21 |

All bugs are currently **open** (no source fixes were authorised). Retest status is PENDING for every bug.

## Index
| ID | Priority | Title |
|---|---|---|
| BUG-009 | P1 | All server-facing flows are simulated: login/register accept anything, contact/newsletter/forgot-password/checkout only fake success |
| BUG-003 | P2 | First request to an unknown product/category slug returns HTTP 200 (soft-404); only later requests return 404 |
| BUG-005 | P2 | Backend and site URLs are hard-coded; no environment configuration; placeholder domain in metadata, sitemap and robots |
| BUG-010 | P2 | Placeholder business details are displayed to users |
| BUG-015 | P2 | Hero carousel swipe never fires on touch devices (touch-action: auto -> pointercancel) |
| BUG-031 | P2 | Seeded demo orders (BP-261201-1001, BP-261210-2044) appear in every browser's order history and track-order |
| BUG-036 | P2 | API failure/empty feed silently replaced by bundled sample catalogue; no circuit breaker (each uncached request waits up to 8s) |
| BUG-037 | P2 | (Unverified, intermittent) /category/fashion returned HTTP 404 on freshly started production servers for ~25 minutes, then stopped |
| BUG-046 | P2 | Hard-coded flash-sale end (2026-12-31) and coupon expiry: sale stays displayed as live at 00:00:00 after it ends; all demo coupons die the same day |
| BUG-055 | P2 | Storefront catalogue is a public demo feed with prices derived from a placeholder USD→BDT rate of 120 |
| BUG-056 | P2 | Fabricated testimonials and unverified business claims shown as fact |
| BUG-057 | P2 | Privacy policy, terms and return policy are generated copy that needs legal review |
| BUG-001 | P3 | eslint 10 violates peer ranges of eslint-config-next's plugins (npm ls exit 1) |
| BUG-002 | P3 | Mobile tab bar covers the footer's copyright line at the bottom of every page (375px) |
| BUG-004 | P3 | Max-price filter placeholder is clipped (79px text in 47px field) |
| BUG-006 | P3 | Dev-mode error: params/searchParams accessed outside <Suspense> on /category/[slug] and /product/[slug] |
| BUG-007 | P3 | Account pages and the order-success page have no <h1> |
| BUG-008 | P3 | Flash-sale countdown unit labels are 10px |
| BUG-013 | P3 | Small touch/click targets: footer and breadcrumb links 19-23px tall, carousel dots 20px wide |
| BUG-016 | P3 | 'Enlarge image' lightbox is smaller (352px) than the inline product image (670px) |
| BUG-017 | P3 | Hero CTA is below the fold on 320x568 and fixed chrome takes ~40% of a small phone screen |
| BUG-018 | P3 | Browser Back does not restore scroll position |
| BUG-019 | P3 | Global 404 page renders without site header/footer/search |
| BUG-020 | P3 | Desktop category nav has no active-page indicator |
| BUG-023 | P3 | Very long unbroken search term overflows the page horizontally |
| BUG-029 | P3 | Phone validation rejects +880 format, Bengali digits and separators |
| BUG-030 | P3 | Form fields lack required/aria-required/aria-describedby; some error messages have no id |
| BUG-033 | P3 | No spam/abuse protection on public forms |
| BUG-035 | P3 | One malformed API record discards the whole remote catalogue (mapper not null-safe) |
| BUG-038 | P3 | No fallback when product images fail to load |
| BUG-040 | P3 | Malformed percent-encoding returns a plain-text HTTP 500 |
| BUG-041 | P3 | Layout shift 0.157 on home under Slow-4G + 4x CPU (mobile) |
| BUG-045 | P3 | Image lightbox dialog is taller than a landscape phone viewport (top -4px, bottom 380px of 375px) |
| BUG-047 | P3 | JSON-LD injected with plain JSON.stringify (no '<' escaping) from API-sourced strings |
| BUG-048 | P3 | No security response headers (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy); X-Powered-By exposed |
| BUG-050 | P3 | 13 routes reuse the site-wide default meta description (home, login, register, forgot-password, account/*, checkout/success) |
| BUG-051 | P3 | No canonical URLs and no noindex on private/duplicate pages (cart, checkout, account, wishlist, login, ?sort/?page variants) |
| BUG-052 | P3 | Open Graph/Twitter tags only on product pages; home, categories and content pages have none |
| BUG-054 | P3 | Customer PII (phone, address, order history) stays in localStorage after logout |
| BUG-059 | P3 | LCP image is lazy-loaded and not prioritised (mobile LCP 3.4s home, 3.2s category, 2.56s product vs 2.5s target) |
| BUG-060 | P3 | Colour-contrast failures: 11px white text on orange promo badges, .eyebrow promo-400 labels, strikethrough old prices |
| BUG-063 | P3 | Image lightbox does not contain focus (Tab leaves the dialog; page behind not inert; aria-modal absent) |
| BUG-064 | P3 | Layout overflows horizontally and clips text when the root font size is 200% (WCAG 1.4.4 proxy) |
| BUG-065 | P3 | Form control borders have ~1.2:1 contrast against the page (WCAG 1.4.11 needs 3:1) |
| BUG-066 | P3 | An order placed as a guest is not linked to the account after the customer logs in |
| BUG-068 | P3 | No error monitoring, analytics, rollback procedure or deployment documentation; README is the create-next-app template |
| BUG-011 | P4 | Hero price chip edge touches carousel controls at 1440px |
| BUG-012 | P4 | /favicon.ico returns 404 |
| BUG-021 | P4 | Footer phone/email are plain text, not tel:/mailto: links |
| BUG-022 | P4 | Search results page does not show the current query in the search box |
| BUG-024 | P4 | Search suggestions list needs two Escape presses to close |
| BUG-025 | P4 | Home tabs ignore Home/End keys |
| BUG-026 | P4 | 'Clear all' in cart and wishlist runs immediately with no confirmation or undo |
| BUG-027 | P4 | Dismissed announcement bar reappears on every reload/page load |
| BUG-028 | P4 | Submitting an empty/whitespace search gives no feedback |
| BUG-032 | P4 | No maximum length on name fields (500 chars accepted) |
| BUG-034 | P4 | Latin digit '2' in order-success summary ('পণ্যের সংখ্যা 2 টি') |
| BUG-039 | P4 | No offline support or message |
| BUG-042 | P4 | Content freshness relies on time only (1h revalidate, 24h stale-while-revalidate); no on-demand invalidation |
| BUG-043 | P4 | Every page loads 10 webfont files (5 weights x 2 subsets) and ~18 route prefetches (font part RESOLVED 2026-12-23, A07: Anek Bangla, 2 font files) |
| BUG-044 | P4 | Cart/wishlist do not sync between open tabs |
| BUG-049 | P4 | Search pages share one static title regardless of query |
| BUG-053 | P4 | Product-card images have empty alt text |
| BUG-058 | P4 | Dead code and redundant dependencies |
| BUG-061 | P4 | Heading order: product-card titles are <h3> directly under <h1> on listing pages |
| BUG-062 | P4 | ~52-57 KB unused JavaScript and legacy-JS polyfills; single render-blocking stylesheet |
| BUG-067 | P4 | No component/E2E/accessibility tests, no CI configuration, no stable test selectors (data-testid) |

### BUG-001 — eslint 10 violates peer ranges of eslint-config-next's plugins (npm ls exit 1)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: BUILD-019, CODE-040
- Environment: Local production build (http://localhost:3100)
- Page URL: -
- Component: -
- File path: -
- Relevant line numbers: devDependencies
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open the affected page.
2. Perform the check described in: Verified: npm ls shows 'invalid' peer for eslint@10.17.0 vs ^9 max.

#### Expected behaviour

The page/feature should satisfy the requirement behind BUILD-019. Pin eslint to ^9 until eslint-config-next's plugins support 10, or upgrade eslint-config-next. would bring it into line.

#### Actual behaviour

Verified: npm ls shows 'invalid' peer for eslint@10.17.0 vs ^9 max.

#### Business impact

CI using `npm ls` or strict peer resolution may fail; plugin rules may break on future eslint changes. Lint passes today.

#### Root cause

Verified: Verified: npm ls shows 'invalid' peer for eslint@10.17.0 vs ^9 max.

#### Evidence

- logs/build-019-npm-ls-full.log

#### Recommended solution

Pin eslint to ^9 until eslint-config-next's plugins support 10, or upgrade eslint-config-next.

#### Retest status

PENDING

---

### BUG-002 — Mobile tab bar covers the footer's copyright line at the bottom of every page (375px)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: UI-021/RESP-019, UI-021, RESP-016, RESP-019, AI-030, AI-034, UX-012
- Environment: Local production build (http://localhost:3100)
- Page URL: all pages @ <768px
- Component: src/app/(shop)/layout.tsx, src/components/layout/mobile-tab-bar.tsx
- File path: src/app/(shop)/layout.tsx
- Relevant line numbers: layout.tsx: pb-[calc(4.5rem+…)] is on #main-content, before <SiteFooter/>
- Browser: Chrome 159
- Viewport: 375x812
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open any page at 375x812.
2. Scroll to the very bottom.
3. Compare the footer copyright line with the fixed bottom tab bar.

#### Expected behaviour

The page/feature should satisfy the requirement behind UI-021/RESP-019. Move the bottom safe padding to the footer (or wrapper around main+footer) on <md. would bring it into line.

#### Actual behaviour

Verified: footer copyright bottom y=764 > tab bar top y=746 at scroll end (375x812), reproduced on /, /about, /category/fashion. Padding was applied to main content, not the footer.

#### Business impact

Last footer content (copyright) is hidden under the fixed bar on phones.

#### Root cause

Verified: Verified: footer copyright bottom y=764 > tab bar top y=746 at scroll end (375x812), reproduced on /, /about, /category/fashion. Padding was applied to main content, not the footer.

#### Evidence

- screenshots/ui-home-bottom-375.png
- logs/resp-sweep.json, logs/resp-interact.json, screenshots/resp-*.png
- logs/resp-interact.json
- see bug

#### Recommended solution

Move the bottom safe padding to the footer (or wrapper around main+footer) on <md.

#### Retest status

PENDING

---

### BUG-003 — First request to an unknown product/category slug returns HTTP 200 (soft-404); only later requests return 404

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: NAV-025/SEO-022/STATE-017/EDGE-016, NAV-025, STATE-017, EDGE-016, SEO-022
- Environment: Local production build (http://localhost:3100)
- Page URL: /product/<unknown>, /category/<unknown>
- Component: src/app/(shop)/product/[slug]/page.tsx:48, category/[slug]/page.tsx (notFound() inside streamed route)
- File path: src/app/(shop)/product/[slug]/page.tsx:48
- Relevant line numbers: product page.tsx:48 `if (!product) notFound()`
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always on the first request for a given slug
- Preconditions: None

#### Steps to reproduce

1. curl -i http://localhost:3100/product/fresh-unknown-slug-123 (first request).
2. Repeat the same curl.

#### Expected behaviour

The page/feature should satisfy the requirement behind NAV-025/SEO-022/STATE-017/EDGE-016. Resolve existence before streaming (validate against generateStaticParams, dynamicParams=false where compatible) so the first response is 404. would bring it into line.

#### Actual behaviour

Verified with curl on 3 fresh slugs: 1st request 200, 2nd request 404 (cached notFound after streaming started).

#### Business impact

Crawlers/bots see 200 for non-existent products, creating soft-404 pages in indexes; each fresh arbitrary slug also creates a new cache entry.

#### Root cause

Verified: Verified with curl on 3 fresh slugs: 1st request 200, 2nd request 404 (cached notFound after streaming started).

#### Evidence

- curl transcript in Phase 01 notes
- Phase 01 curl evidence
- logs/nav.json
- Phase 01 curl

#### Recommended solution

Resolve existence before streaming (validate against generateStaticParams, dynamicParams=false where compatible) so the first response is 404.

#### Retest status

PENDING

---

### BUG-004 — Max-price filter placeholder is clipped (79px text in 47px field)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: UI-020
- Environment: Local production build (http://localhost:3100)
- Page URL: /category/*, /search
- Component: src/components/listing/filter-panel.tsx
- File path: src/components/listing/filter-panel.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: 1440x900
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /category/*, /search (any matching route).
2. Perform the check described in: Verified by text measurement at 1024/1280/1440px: textW=79 > available=47.

#### Expected behaviour

The page/feature should satisfy the requirement behind UI-020. Widen the price inputs or shorten placeholder; stack min/max if narrow. would bring it into line.

#### Actual behaviour

Verified by text measurement at 1024/1280/1440px: textW=79 > available=47.

#### Business impact

Placeholder '৳১৯,২০,০০০' is cut off; large values will also clip.

#### Root cause

Verified: Verified by text measurement at 1024/1280/1440px: textW=79 > available=47.

#### Evidence

- logs/ui-metrics.json, logs/ui-metrics2.json, logs/ui-extra.json, screenshots/ui-category-filter-1440.png

#### Recommended solution

Widen the price inputs or shorten placeholder; stack min/max if narrow.

#### Retest status

PENDING

---

### BUG-005 — Backend and site URLs are hard-coded; no environment configuration; placeholder domain in metadata, sitemap and robots

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: API-001/002, SEO-006/011/012/028, DEPLOY-005/021, BUILD-015, API-001, API-002, SEO-012, SEO-013, SEO-028, CODE-021, DEPLOY-002, DEPLOY-003, DEPLOY-021
- Environment: Local production build (http://localhost:3100)
- Page URL: sitemap.xml, robots.txt, canonical/OG
- Component: src/services/remote/dummyjson.ts (BASE_URL), src/config/site.ts (url)
- File path: src/services/remote/dummyjson.ts (BASE_URL)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. curl http://localhost:3100/sitemap.xml and /robots.txt.
2. grep -r process.env src → 0 hits.

#### Expected behaviour

The page/feature should satisfy the requirement behind API-001/002, SEO-006/011/012/028, DEPLOY-005/021. Read API base URL and site URL from env (NEXT_PUBLIC_SITE_URL, API_URL). would bring it into line.

#### Actual behaviour

Verified: sitemap <loc> and robots Sitemap line use www.example.com; the app reads no environment variables.

#### Business impact

Sitemap/robots/OG point to https://www.example.com; switching to staging/production API needs code edits. Search engines would be told the wrong host.

#### Root cause

Verified: Verified: sitemap <loc> and robots Sitemap line use www.example.com; the app reads no environment variables.

#### Evidence

- grep process.env
- src/services/remote/dummyjson.ts:11
- grep process.env (0 hits)
- logs/sitemap.xml, logs/nav.json

#### Recommended solution

Read API base URL and site URL from env (NEXT_PUBLIC_SITE_URL, API_URL).

#### Retest status

PENDING

---

### BUG-006 — Dev-mode error: params/searchParams accessed outside <Suspense> on /category/[slug] and /product/[slug]

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: BUILD-017/DEV-004, DEV-004
- Environment: Local production build (http://localhost:3100)
- Page URL: /category/*, /product/* (next dev)
- Component: category/[slug]/page.tsx, product/[slug]/page.tsx
- File path: category/[slug]/page.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: 375x812
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /category/*, /product/* (next dev) (any matching route).
2. Perform the check described in: Verified in dev console on both routes at 375 and 1440 (4/4 loads): 'Route "/category/[slug]": Next.js encountered URL data during prerendering or a navigation…'.

#### Expected behaviour

The page/feature should satisfy the requirement behind BUILD-017/DEV-004. Read params inside a Suspense child or export `instant = false` as done for the account pages. would bring it into line.

#### Actual behaviour

Verified in dev console on both routes at 375 and 1440 (4/4 loads): 'Route "/category/[slug]": Next.js encountered URL data during prerendering or a navigation…'.

#### Business impact

Next dev reports a blocking-route navigation error (instant navigation validation). Production works, but these routes cannot be navigated instantly and the dev overlay shows an error.

#### Root cause

Verified: Verified in dev console on both routes at 375 and 1440 (4/4 loads): 'Route "/category/[slug]": Next.js encountered URL data during prerendering or a navigation…'.

#### Evidence

- logs/crawl.json, logs/dev-net.json, logs/devcheck.json

#### Recommended solution

Read params inside a Suspense child or export `instant = false` as done for the account pages.

#### Retest status

PENDING

---

### BUG-007 — Account pages and the order-success page have no <h1>

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: A11Y-001/SEO-003, SEO-003, A11Y-001
- Environment: Local production build (http://localhost:3100)
- Page URL: /account, /account/profile, /account/addresses, /account/orders, /checkout/success
- Component: components/account/account-shell.tsx, checkout success
- File path: components/account/account-shell.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: Simulated signed-in customer (any credentials)

#### Steps to reproduce

1. Open /account, /account/profile, /account/addresses, /account/orders, /checkout/success.
2. Perform the check described in: Verified: h1 count 0 on these 6 routes in the crawl and axe.

#### Expected behaviour

The page/feature should satisfy the requirement behind A11Y-001/SEO-003. Render the page title as an <h1>. would bring it into line.

#### Actual behaviour

Verified: h1 count 0 on these 6 routes in the crawl and axe.

#### Business impact

No top-level heading for screen-reader and outline navigation (axe page-has-heading-one).

#### Root cause

Verified: Verified: h1 count 0 on these 6 routes in the crawl and axe.

#### Evidence

- logs/crawl.json
- logs/a11y.json

#### Recommended solution

Render the page title as an <h1>.

#### Retest status

PENDING

---

### BUG-008 — Flash-sale countdown unit labels are 10px

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: UI-004
- Environment: Local production build (http://localhost:3100)
- Page URL: /
- Component: src/components/home/flash-sale-timer.tsx
- File path: src/components/home/flash-sale-timer.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /.
2. Perform the check described in: Verified computed font-size 10px.

#### Expected behaviour

The page/feature should satisfy the requirement behind UI-004. Use >=12px. would bring it into line.

#### Actual behaviour

Verified computed font-size 10px.

#### Business impact

Bengali glyphs at 10px are hard to read (দিন/ঘণ্টা/মিনিট/সেকেন্ড).

#### Root cause

Verified: Verified computed font-size 10px.

#### Evidence

- logs/ui-metrics.json, logs/ui-metrics2.json, logs/ui-extra.json, screenshots/

#### Recommended solution

Use >=12px.

#### Retest status

PENDING

---

### BUG-009 — All server-facing flows are simulated: login/register accept anything, contact/newsletter/forgot-password/checkout only fake success

- Priority: P1 (High), release decision: BLOCK
- Severity: High
- Related test ID: FORM-019/031/034/036, AI-001..004/036, SEC-009, FORM-009, FORM-019, FORM-031, FORM-034, FORM-036, FORM-020, EDGE-002, SEC-009, SEC-013, AI-001, AI-003, AI-004, AI-011, AI-024, AI-036, SHOP-027, UX-011, UX-020, JOURNEY-027, JOURNEY-029, JOURNEY-030, JOURNEY-031, DEPLOY-004
- Environment: Local production build (http://localhost:3100)
- Page URL: /login /register /forgot-password /contact / (newsletter) /checkout
- Component: login-form, register-form, forgot-password-form, contact-form, newsletter-form, checkout-view, stores/auth-store, orders-store
- File path: login-form
- Relevant line numbers: setTimeout(...) 'simulated request' in 6 files
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: Simulated signed-in customer (any credentials)

#### Steps to reproduce

1. Open /login and sign in with any email and the password '        ' (8 spaces) or '123456'.
2. Open /contact, fill the form, submit; watch DevTools Network (offline mode also works).
3. Open /checkout with an item in the cart and place a COD order.

#### Expected behaviour

The page/feature should satisfy the requirement behind FORM-019/031/034/036, AI-001..004/036, SEC-009. Connect NestJS API (auth, orders, contact, newsletter) and replace local simulation; until then label clearly or disable. would bring it into line.

#### Actual behaviour

Verified: 0 non-GET network requests during any submission; submissions succeed while the browser is offline; login accepted password '        ' for any email; success copy states completion.

#### Business impact

Users are told 'message sent', 'subscribed', 'order received', 'account created', 'login successful' although nothing leaves the browser. Any email/password (even 8 spaces) logs in. Orders live only in localStorage. Not releasable as a real shop. (Frontend-only is the original spec, so this is a known gap, not an accident, but it blocks release.)

#### Root cause

Verified: Verified: 0 non-GET network requests during any submission; submissions succeed while the browser is offline; login accepted password '        ' for any email; success copy states completion.

#### Evidence

- logs/forms.json
- logs/forms-b.json
- logs/forms-c.json
- sec-browser.cjs output

#### Recommended solution

Connect NestJS API (auth, orders, contact, newsletter) and replace local simulation; until then label clearly or disable.

#### Retest status

PENDING

---

### BUG-010 — Placeholder business details are displayed to users

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: UI-031, NAV-013, AI-009, AI-031, DEPLOY-020
- Environment: Local production build (http://localhost:3100)
- Page URL: footer on all pages, /contact
- Component: src/config/site.ts
- File path: src/config/site.ts
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open any page and read the footer (phone +880 9612-000000, support@example.com, social links).

#### Expected behaviour

The page/feature should satisfy the requirement behind UI-031. Replace with real business details (owner already said they will supply them). would bring it into line.

#### Actual behaviour

Verified in rendered footer text and source comments.

#### Business impact

Phone +880 9612-000000, support@example.com, generic facebook/instagram/youtube links, address and stats are unverified placeholders.

#### Root cause

Verified: Verified in rendered footer text and source comments.

#### Evidence

- logs/ui-extra.json
- logs/nav.json
- see bug
- src/config/site.ts

#### Recommended solution

Replace with real business details (owner already said they will supply them).

#### Retest status

PENDING

---

### BUG-011 — Hero price chip edge touches carousel controls at 1440px

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: UI-021
- Environment: Local production build (http://localhost:3100)
- Page URL: /
- Component: src/components/home/hero-carousel.tsx
- File path: src/components/home/hero-carousel.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: 1440x900
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /.
2. Perform the check described in: Observed in screenshot screenshots/1440x900-home.png.

#### Expected behaviour

The page/feature should satisfy the requirement behind UI-021. Add vertical spacing between chip and controls. would bring it into line.

#### Actual behaviour

Observed in screenshot screenshots/1440x900-home.png.

#### Business impact

Chip bottom y=660 vs controls top y=657 in the 1440x900 screenshot; visually crowded.

#### Root cause

Verified: Observed in screenshot screenshots/1440x900-home.png.

#### Evidence

- screenshots/1440x900-home.png

#### Recommended solution

Add vertical spacing between chip and controls.

#### Retest status

PENDING

---

### BUG-012 — /favicon.ico returns 404

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: UI-033
- Environment: Local production build (http://localhost:3100)
- Page URL: /favicon.ico
- Component: src/app/
- File path: src/app/
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /favicon.ico.
2. Perform the check described in: Verified HTTP 404; icon.png/apple-icon.png (200) are declared via link tags.

#### Expected behaviour

The page/feature should satisfy the requirement behind UI-033. Optionally add favicon.ico. would bring it into line.

#### Actual behaviour

Verified HTTP 404; icon.png/apple-icon.png (200) are declared via link tags.

#### Business impact

Browsers using <link rel=icon> are fine; some crawlers/feed readers request /favicon.ico directly.

#### Root cause

Verified: Verified HTTP 404; icon.png/apple-icon.png (200) are declared via link tags.

#### Evidence

- logs/ui-extra.json

#### Recommended solution

Optionally add favicon.ico.

#### Retest status

PENDING

---

### BUG-013 — Small touch/click targets: footer and breadcrumb links 19-23px tall, carousel dots 20px wide

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: A11Y-017/UI, A11Y-017
- Environment: Local production build (http://localhost:3100)
- Page URL: footer, breadcrumbs, hero
- Component: site-footer.tsx, breadcrumb.tsx, hero-carousel.tsx
- File path: site-footer.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open footer, breadcrumbs, hero.
2. Perform the check described in: Measured in ui-metrics: A[হোম] 22x20, footer links x23, slide dots 20x44, checkbox 16x16.

#### Expected behaviour

The page/feature should satisfy the requirement behind A11Y-017/UI. Increase padding/hit areas. would bring it into line.

#### Actual behaviour

Measured in ui-metrics: A[হোম] 22x20, footer links x23, slide dots 20x44, checkbox 16x16.

#### Business impact

Below the 24x24px minimum of WCAG 2.2 SC 2.5.8 and far below the 44-48px touch guidance.

#### Root cause

Verified: Measured in ui-metrics: A[হোম] 22x20, footer links x23, slide dots 20x44, checkbox 16x16.

#### Evidence

- logs/ui-metrics.json

#### Recommended solution

Increase padding/hit areas.

#### Retest status

PENDING

---

### BUG-015 — Hero carousel swipe never fires on touch devices (touch-action: auto -> pointercancel)

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: RESP-033, FUNC-007
- Environment: Local production build (http://localhost:3100)
- Page URL: /
- Component: src/components/home/hero-carousel.tsx
- File path: src/components/home/hero-carousel.tsx
- Relevant line numbers: onPointerDown/onPointerUp (~66-75)
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open / at 375x812 with touch emulation.
2. Swipe horizontally on the hero carousel (CDP touch events).

#### Expected behaviour

The page/feature should satisfy the requirement behind RESP-033. Set touch-action: pan-y on the carousel container (Tailwind touch-pan-y) and/or handle pointercancel. would bring it into line.

#### Actual behaviour

Verified: event trace on a horizontal touch swipe was pointerdown > touchstart > pointermove > pointercancel > touchend; computed touch-action is 'auto', so the browser takes the pan and cancels the pointer, so onPointerUp never runs.

#### Business impact

Main home banner cannot be swiped on phones although the code comment and UX advertise swiping. Arrows and dots still work (workaround).

#### Root cause

Verified: Verified: event trace on a horizontal touch swipe was pointerdown > touchstart > pointermove > pointercancel > touchend; computed touch-action is 'auto', so the browser takes the pan and cancels the pointer, so onPointerUp never runs.

#### Evidence

- logs/resp-interact.json (swipe), look6
- logs/resp-interact.json

#### Recommended solution

Set touch-action: pan-y on the carousel container (Tailwind touch-pan-y) and/or handle pointercancel.

#### Retest status

PENDING

---

### BUG-016 — 'Enlarge image' lightbox is smaller (352px) than the inline product image (670px)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: FUNC-017/RESP-015, RESP-015, FUNC-017
- Environment: Local production build (http://localhost:3100)
- Page URL: /product/*
- Component: src/components/product/product-gallery.tsx
- File path: src/components/product/product-gallery.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: 1440x900
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /product/* (any matching route).
2. Perform the check described in: Verified at 1440x900: inline 670x670, dialog 384x384 with 352x352 image (default dialog max-w-sm).

#### Expected behaviour

The page/feature should satisfy the requirement behind FUNC-017/RESP-015. Widen the lightbox (e.g. max-w-3xl, 90vmin) and serve a larger source. would bring it into line.

#### Actual behaviour

Verified at 1440x900: inline 670x670, dialog 384x384 with 352x352 image (default dialog max-w-sm).

#### Business impact

Clicking 'বড় করে দেখুন' shows a smaller picture than already on screen on desktop; no real zoom benefit.

#### Root cause

Verified: Verified at 1440x900: inline 670x670, dialog 384x384 with 352x352 image (default dialog max-w-sm).

#### Evidence

- screenshots/resp-lightbox-375.png, resp-lightbox-1440.png
- screenshots/resp-lightbox-1440.png

#### Recommended solution

Widen the lightbox (e.g. max-w-3xl, 90vmin) and serve a larger source.

#### Retest status

PENDING

---

### BUG-017 — Hero CTA is below the fold on 320x568 and fixed chrome takes ~40% of a small phone screen

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: RESP-007/RESP-012, RESP-007, RESP-012
- Environment: Local production build (http://localhost:3100)
- Page URL: /
- Component: hero-carousel.tsx, site-header.tsx, mobile-tab-bar.tsx
- File path: hero-carousel.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: 320x568
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /.
2. Perform the check described in: Measured heroH 608 > 568 viewport; header 154px; tab bar 74px.

#### Expected behaviour

The page/feature should satisfy the requirement behind RESP-007/RESP-012. Reduce hero height/header height on short viewports. would bring it into line.

#### Actual behaviour

Measured heroH 608 > 568 viewport; header 154px; tab bar 74px.

#### Business impact

On iPhone-SE-1st-gen-size screens the primary CTA starts at y=584 of 568; header (154px) + tab bar (74px) leave ~340px.

#### Root cause

Verified: Measured heroH 608 > 568 viewport; header 154px; tab bar 74px.

#### Evidence

- logs/resp-interact.json

#### Recommended solution

Reduce hero height/header height on short viewports.

#### Retest status

PENDING

---

### BUG-018 — Browser Back does not restore scroll position

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: NAV-023
- Environment: Local production build (http://localhost:3100)
- Page URL: / and /category/*
- Component: App Router navigation (client)
- File path: App Router navigation (client)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open / and /category/* (any matching route).
2. Perform the check described in: Verified: home y 1400 -> 0 after Back; category y 1318 -> 195, stable at 0.3/0.9/2.5s. Cause not isolated (hypothesis: streamed/Suspense content height not yet present when restoration runs).

#### Expected behaviour

The page/feature should satisfy the requirement behind NAV-023. Investigate scroll restoration with Cache Components/PPR; consider sessionStorage scroll restore for list pages. would bring it into line.

#### Actual behaviour

Verified: home y 1400 -> 0 after Back; category y 1318 -> 195, stable at 0.3/0.9/2.5s. Cause not isolated (hypothesis: streamed/Suspense content height not yet present when restoration runs).

#### Business impact

After opening a product from a long list and pressing Back, the page jumps to the top (home) or ~195px (category) instead of the previous position; users lose their place.

#### Root cause

UNVERIFIED — Verified: home y 1400 -> 0 after Back; category y 1318 -> 195, stable at 0.3/0.9/2.5s. Cause not isolated (hypothesis: streamed/Suspense content height not yet present when restoration runs).

#### Evidence

- logs/nav2 (restore_home)
- logs/nav2 (restore_category)

#### Recommended solution

Investigate scroll restoration with Cache Components/PPR; consider sessionStorage scroll restore for list pages.

#### Retest status

PENDING

---

### BUG-019 — Global 404 page renders without site header/footer/search

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: NAV-026
- Environment: Local production build (http://localhost:3100)
- Page URL: /no-such-page
- Component: src/app/not-found.tsx (outside (shop) layout)
- File path: src/app/not-found.tsx (outside (shop) layout)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /no-such-page.
2. Perform the check described in: Verified: header/footer/search absent on /no-such-page; present on /product/<missing>.

#### Expected behaviour

The page/feature should satisfy the requirement behind NAV-026. Wrap not-found in the shop shell or render SiteHeader/SiteFooter in it. would bring it into line.

#### Actual behaviour

Verified: header/footer/search absent on /no-such-page; present on /product/<missing>.

#### Business impact

A user hitting any invalid URL lands on a bare page with only two links; the unknown-product 404 inside (shop) does show the header, so the experience is inconsistent.

#### Root cause

Verified: Verified: header/footer/search absent on /no-such-page; present on /product/<missing>.

#### Evidence

- screenshots/nav-404-1440.png

#### Recommended solution

Wrap not-found in the shop shell or render SiteHeader/SiteFooter in it.

#### Retest status

PENDING

---

### BUG-020 — Desktop category nav has no active-page indicator

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: NAV-009, UX-004
- Environment: Local production build (http://localhost:3100)
- Page URL: /category/*
- Component: src/components/layout/main-navigation.tsx
- File path: src/components/layout/main-navigation.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /category/* (any matching route).
2. Perform the check described in: Verified computed colour/background identical for /category/fashion on the fashion page; aria-current null.

#### Expected behaviour

The page/feature should satisfy the requirement behind NAV-009. Set aria-current='page' and an active style from usePathname. would bring it into line.

#### Actual behaviour

Verified computed colour/background identical for /category/fashion on the fashion page; aria-current null.

#### Business impact

Current category link is styled identically to the others and has no aria-current, so users and screen readers cannot tell where they are.

#### Root cause

Verified: Verified computed colour/background identical for /category/fashion on the fashion page; aria-current null.

#### Evidence

- logs/nav.json
- screenshots/, logs/journey.json

#### Recommended solution

Set aria-current='page' and an active style from usePathname.

#### Retest status

PENDING

---

### BUG-021 — Footer phone/email are plain text, not tel:/mailto: links

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: NAV-014/015, NAV-014, NAV-015
- Environment: Local production build (http://localhost:3100)
- Page URL: footer
- Component: src/components/layout/site-footer.tsx
- File path: src/components/layout/site-footer.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open footer.
2. Perform the check described in: Verified 0 tel:/mailto: anchors in footer.

#### Expected behaviour

The page/feature should satisfy the requirement behind NAV-014/015. Wrap in <a href='tel:…'>/<a href='mailto:…'>. would bring it into line.

#### Actual behaviour

Verified 0 tel:/mailto: anchors in footer.

#### Business impact

Mobile users cannot tap to call/email from the footer (the contact page does have links).

#### Root cause

Verified: Verified 0 tel:/mailto: anchors in footer.

#### Evidence

- logs/nav2

#### Recommended solution

Wrap in <a href='tel:…'>/<a href='mailto:…'>.

#### Retest status

PENDING

---

### BUG-022 — Search results page does not show the current query in the search box

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: NAV-030
- Environment: Local production build (http://localhost:3100)
- Page URL: /search?q=*
- Component: src/components/layout/search-bar.tsx
- File path: src/components/layout/search-bar.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /search?q=* (any matching route).
2. Perform the check described in: Verified input value '' on /search?q=ঘড়ি (also after refresh).

#### Expected behaviour

The page/feature should satisfy the requirement behind NAV-030. Initialise the input from the q search param. would bring it into line.

#### Actual behaviour

Verified input value '' on /search?q=ঘড়ি (also after refresh).

#### Business impact

After searching or refreshing, the header search input is empty although results are for the query (only the heading shows it).

#### Root cause

Verified: Verified input value '' on /search?q=ঘড়ি (also after refresh).

#### Evidence

- logs/nav2

#### Recommended solution

Initialise the input from the q search param.

#### Retest status

PENDING

---

### BUG-023 — Very long unbroken search term overflows the page horizontally

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: FUNC-011/EDGE-008/RESP-034, RESP-034, FUNC-011, EDGE-008
- Environment: Local production build (http://localhost:3100)
- Page URL: /search?q=<400 chars>
- Component: src/app/(shop)/search/page.tsx (heading/no-results text)
- File path: src/app/(shop)/search/page.tsx (heading/no-results text)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /search?q=<400 chars>.
2. Perform the check described in: Verified scrollWidth > clientWidth with a 400-char query.

#### Expected behaviour

The page/feature should satisfy the requirement behind FUNC-011/EDGE-008/RESP-034. Add break-words / overflow-wrap:anywhere to the heading and message; truncate echoed query. would bring it into line.

#### Actual behaviour

Verified scrollWidth > clientWidth with a 400-char query.

#### Business impact

Pasting a long unbroken string breaks layout (horizontal scroll) on the results page.

#### Root cause

Verified: Verified scrollWidth > clientWidth with a 400-char query.

#### Evidence

- logs/func-c.json

#### Recommended solution

Add break-words / overflow-wrap:anywhere to the heading and message; truncate echoed query.

#### Retest status

PENDING

---

### BUG-024 — Search suggestions list needs two Escape presses to close

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: FUNC-002/011, FUNC-002
- Environment: Local production build (http://localhost:3100)
- Page URL: header search
- Component: src/components/layout/search-bar.tsx
- File path: src/components/layout/search-bar.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open header search.
2. Perform the check described in: Verified: after typing, first Escape left 5 options visible, second closed it (aria-expanded false only after 2nd).

#### Expected behaviour

The page/feature should satisfy the requirement behind FUNC-002/011. Close on first Escape (clear active option and set open=false). would bring it into line.

#### Actual behaviour

Verified: after typing, first Escape left 5 options visible, second closed it (aria-expanded false only after 2nd).

#### Business impact

Keyboard users expect Escape to close the listbox immediately (ARIA combobox pattern).

#### Root cause

Verified: Verified: after typing, first Escape left 5 options visible, second closed it (aria-expanded false only after 2nd).

#### Evidence

- logs/func-d.json

#### Recommended solution

Close on first Escape (clear active option and set open=false).

#### Retest status

PENDING

---

### BUG-025 — Home tabs ignore Home/End keys

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: FUNC-003, A11Y-028
- Environment: Local production build (http://localhost:3100)
- Page URL: /
- Component: src/components/home/product-tabs.tsx
- File path: src/components/home/product-tabs.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /.
2. Perform the check described in: Verified: after Home the selected tab stayed the last tab.

#### Expected behaviour

The page/feature should satisfy the requirement behind FUNC-003. Handle Home/End in onKeyDown. would bring it into line.

#### Actual behaviour

Verified: after Home the selected tab stayed the last tab.

#### Business impact

ARIA tabs pattern expects Home/End; ArrowRight/Left work.

#### Root cause

Verified: Verified: after Home the selected tab stayed the last tab.

#### Evidence

- logs/func-e.json

#### Recommended solution

Handle Home/End in onKeyDown.

#### Retest status

PENDING

---

### BUG-026 — 'Clear all' in cart and wishlist runs immediately with no confirmation or undo

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: FUNC-035/UX-017, FUNC-035, FORM-017, UX-017
- Environment: Local production build (http://localhost:3100)
- Page URL: /cart, /wishlist
- Component: cart-view / wishlist page
- File path: cart-view / wishlist page
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: At least one item in the cart

#### Steps to reproduce

1. Open /cart, /wishlist.
2. Perform the check described in: Verified: no native confirm and no custom dialog appeared.

#### Expected behaviour

The page/feature should satisfy the requirement behind FUNC-035/UX-017. Add confirm dialog or an undo toast. would bring it into line.

#### Actual behaviour

Verified: no native confirm and no custom dialog appeared.

#### Business impact

One accidental tap removes every item.

#### Root cause

Verified: Verified: no native confirm and no custom dialog appeared.

#### Evidence

- logs/func-e.json
- logs/forms-d.json

#### Recommended solution

Add confirm dialog or an undo toast.

#### Retest status

PENDING

---

### BUG-027 — Dismissed announcement bar reappears on every reload/page load

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: FUNC-034
- Environment: Local production build (http://localhost:3100)
- Page URL: all
- Component: src/components/layout/announcement-bar.tsx
- File path: src/components/layout/announcement-bar.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open all.
2. Perform the check described in: Verified: closed, reloaded, button present again.

#### Expected behaviour

The page/feature should satisfy the requirement behind FUNC-034. Persist dismissal in sessionStorage. would bring it into line.

#### Actual behaviour

Verified: closed, reloaded, button present again.

#### Business impact

Dismissal is not remembered; minor annoyance.

#### Root cause

Verified: Verified: closed, reloaded, button present again.

#### Evidence

- logs/func-d.json

#### Recommended solution

Persist dismissal in sessionStorage.

#### Retest status

PENDING

---

### BUG-028 — Submitting an empty/whitespace search gives no feedback

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: FUNC-001/011, FUNC-001, FUNC-011
- Environment: Local production build (http://localhost:3100)
- Page URL: header search
- Component: search-bar.tsx
- File path: search-bar.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open header search.
2. Perform the check described in: Verified: URL unchanged, no toast/validation.

#### Expected behaviour

The page/feature should satisfy the requirement behind FUNC-001/011. Focus the input and show a hint. would bring it into line.

#### Actual behaviour

Verified: URL unchanged, no toast/validation.

#### Business impact

Pressing 'খুঁজুন' with an empty box silently does nothing.

#### Root cause

Verified: Verified: URL unchanged, no toast/validation.

#### Evidence

- logs/func-a.json
- logs/func-c.json

#### Recommended solution

Focus the input and show a hint.

#### Retest status

PENDING

---

### BUG-029 — Phone validation rejects +880 format, Bengali digits and separators

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: FORM-005
- Environment: Local production build (http://localhost:3100)
- Page URL: register, contact, checkout, profile, address, track
- Component: src/lib/checkout.ts (BD_PHONE = /^01[3-9]\d{8}$/)
- File path: src/lib/checkout.ts (BD_PHONE = /^01[3-9]\d{8}$/)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open register, contact, checkout, profile, address, track.
2. Perform the check described in: Verified: '+8801712345678', '০১৭১২৩৪৫৬৭৮', '01712-345678', '01712 345 678', '8801712345678' all rejected on every form tested.

#### Expected behaviour

The page/feature should satisfy the requirement behind FORM-005. Normalise (convert Bengali digits, strip spaces/hyphens, accept +880/880 prefix) before validating. would bring it into line.

#### Actual behaviour

Verified: '+8801712345678', '০১৭১২৩৪৫৬৭৮', '01712-345678', '01712 345 678', '8801712345678' all rejected on every form tested.

#### Business impact

Bengali-first users commonly type ০১৭… or +8801…; both are rejected with an error that only shows the English-digit pattern.

#### Root cause

Verified: Verified: '+8801712345678', '০১৭১২৩৪৫৬৭৮', '01712-345678', '01712 345 678', '8801712345678' all rejected on every form tested.

#### Evidence

- logs/forms.json
- logs/forms-e.json

#### Recommended solution

Normalise (convert Bengali digits, strip spaces/hyphens, accept +880/880 prefix) before validating.

#### Retest status

PENDING

---

### BUG-030 — Form fields lack required/aria-required/aria-describedby; some error messages have no id

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: FORM-015/024, A11Y-010/021, FORM-015, FORM-024, A11Y-021
- Environment: Local production build (http://localhost:3100)
- Page URL: all forms
- Component: components/forms/form-field.tsx and form components
- File path: components/forms/form-field.tsx and form components
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open all forms.
2. Perform the check described in: Verified: required=false and aria-required=null on every field; aria-describedby=null with errors present; register terms alert has empty id.

#### Expected behaviour

The page/feature should satisfy the requirement behind FORM-015/024, A11Y-010/021. Set aria-required, aria-describedby={id}-error; give the checkbox error an id; add autocomplete=tel. would bring it into line.

#### Actual behaviour

Verified: required=false and aria-required=null on every field; aria-describedby=null with errors present; register terms alert has empty id.

#### Business impact

Screen readers are not told which fields are required, and errors (role=alert) are not programmatically tied to their input. Register 'terms' error has no id. Track-order phone has no autocomplete.

#### Root cause

Verified: Verified: required=false and aria-required=null on every field; aria-describedby=null with errors present; register terms alert has empty id.

#### Evidence

- logs/forms.json

#### Recommended solution

Set aria-required, aria-describedby={id}-error; give the checkbox error an id; add autocomplete=tel.

#### Retest status

PENDING

---

### BUG-031 — Seeded demo orders (BP-261201-1001, BP-261210-2044) appear in every browser's order history and track-order

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: AI-005/AI-011, FORM-031, FORM-019, FORM-031, CODE-009, AI-002, AI-005, AI-028
- Environment: Local production build (http://localhost:3100)
- Page URL: /account/orders, /track-order
- Component: src/data/orders.ts, stores/orders-store.ts
- File path: src/data/orders.ts
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: At least one item in the cart

#### Steps to reproduce

1. Open a fresh browser profile, log in, open /account/orders.

#### Expected behaviour

The page/feature should satisfy the requirement behind AI-005/AI-011, FORM-031. Remove seed data from the production store (keep only for tests/dev). would bring it into line.

#### Actual behaviour

Verified: a fresh context with an empty localStorage already contains these 2 orders; single checkout produces count 3.

#### Business impact

A brand-new customer sees two orders they never placed; /track-order accepts a published demo order/phone pair.

#### Root cause

Verified: Verified: a fresh context with an empty localStorage already contains these 2 orders; single checkout produces count 3.

#### Evidence

- logs/forms-c.json
- grep
- see bug

#### Recommended solution

Remove seed data from the production store (keep only for tests/dev).

#### Retest status

PENDING

---

### BUG-032 — No maximum length on name fields (500 chars accepted)

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: FORM-008
- Environment: Local production build (http://localhost:3100)
- Page URL: register, contact (name), profile
- Component: register-form, contact-form, profile-form
- File path: register-form
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open register, contact (name), profile.
2. Perform the check described in: Verified: 500-char name accepted on register and contact.

#### Expected behaviour

The page/feature should satisfy the requirement behind FORM-008. Add .max(80) like checkout. would bring it into line.

#### Actual behaviour

Verified: 500-char name accepted on register and contact.

#### Business impact

Very long names are accepted and stored; checkout name does cap at 80.

#### Root cause

Verified: Verified: 500-char name accepted on register and contact.

#### Evidence

- logs/forms.json

#### Recommended solution

Add .max(80) like checkout.

#### Retest status

PENDING

---

### BUG-033 — No spam/abuse protection on public forms

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: FORM-030
- Environment: Local production build (http://localhost:3100)
- Page URL: contact, newsletter, register, forgot-password
- Component: forms
- File path: forms
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open contact, newsletter, register, forgot-password.
2. Perform the check described in: Verified: no honeypot field, captcha script or rate-limit UI found.

#### Expected behaviour

The page/feature should satisfy the requirement behind FORM-030. Add server rate limiting plus a honeypot/Turnstile. would bring it into line.

#### Actual behaviour

Verified: no honeypot field, captcha script or rate-limit UI found.

#### Business impact

When a real backend is attached these endpoints will be open to bots (no captcha, honeypot, rate limit, or token).

#### Root cause

Verified: Verified: no honeypot field, captcha script or rate-limit UI found.

#### Evidence

- logs/forms.json
- logs/forms-b.json

#### Recommended solution

Add server rate limiting plus a honeypot/Turnstile.

#### Retest status

PENDING

---

### BUG-034 — Latin digit '2' in order-success summary ('পণ্যের সংখ্যা 2 টি')

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: LANG-019, LANG-018, SHOP-040
- Environment: Local production build (http://localhost:3100)
- Page URL: /checkout/success
- Component: checkout success view
- File path: checkout success view
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: At least one item in the cart

#### Steps to reproduce

1. Open /checkout/success.
2. Perform the check described in: Observed in rendered text.

#### Expected behaviour

The page/feature should satisfy the requirement behind LANG-019. Use toBengaliDigits/formatCount. would bring it into line.

#### Actual behaviour

Observed in rendered text.

#### Business impact

Inconsistent numerals on a Bengali page.

#### Root cause

Verified: Observed in rendered text.

#### Evidence

- logs/edge-c.json
- screenshots/journey-desktop-success.png

#### Recommended solution

Use toBengaliDigits/formatCount.

#### Retest status

PENDING

---

### BUG-035 — One malformed API record discards the whole remote catalogue (mapper not null-safe)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: STATE-005/006/007/018, STATE-005, STATE-006, STATE-007, STATE-018, API-025
- Environment: Local production build (http://localhost:3100); simulated upstream via QA-only fetch stub
- Page URL: dynamic routes
- Component: src/services/remote/dummyjson.ts (mapDummyProduct)
- File path: src/services/remote/dummyjson.ts (mapDummyProduct)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open dynamic routes.
2. Perform the check described in: Verified (simulated): server log 'TypeError: Cannot read properties of null (reading length)'; search then served mock data (1 result instead of 11).

#### Expected behaviour

The page/feature should satisfy the requirement behind STATE-005/006/007/018. Skip/repair individual bad records and report them; never fail the whole feed for one item. would bring it into line.

#### Actual behaviour

Verified (simulated): server log 'TypeError: Cannot read properties of null (reading length)'; search then served mock data (1 result instead of 11).

#### Business impact

A single product with images:null or tags:null throws TypeError; the catch in loadCatalog() hides it and swaps in the bundled mock catalogue for every visitor.

#### Root cause

Verified: Verified (simulated): server log 'TypeError: Cannot read properties of null (reading length)'; search then served mock data (1 result instead of 11).

#### Evidence

- logs/api-modes.json

#### Recommended solution

Skip/repair individual bad records and report them; never fail the whole feed for one item.

#### Retest status

PENDING

---

### BUG-036 — API failure/empty feed silently replaced by bundled sample catalogue; no circuit breaker (each uncached request waits up to 8s)

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: STATE-004/010/012, API-007/018, AI-032, STATE-004, STATE-010, STATE-012, API-007, EDGE-004, CODE-026, AI-013, AI-014, AI-032
- Environment: Local production build (http://localhost:3100); simulated upstream via QA-only fetch stub
- Page URL: search, filtered category pages, unknown product
- Component: src/services/catalog.service.ts loadCatalog(), remote/dummyjson.ts
- File path: src/services/catalog.service.ts loadCatalog()
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Start a production server with the QA fetch stub (fetch-patch.cjs) in modes fail/http500/empty/slow10.
2. Open /search?q=ঘড়ি.

#### Expected behaviour

The page/feature should satisfy the requirement behind STATE-004/010/012, API-007/018, AI-032. Surface an error state or cached last-good data, log/alert failures, add negative caching or a short timeout. would bring it into line.

#### Actual behaviour

Verified (simulated): fail/500/429/bad JSON/empty all return 200 pages built from src/data; slow10 mode made /search take ~10s; catch block is empty.

#### Business impact

During an outage (or when the feed is legitimately empty) shoppers silently see different sample products/prices; nothing is logged or alerted; failures are not cached, so every dynamic request blocks for up to 8 seconds first.

#### Root cause

Verified: Verified (simulated): fail/500/429/bad JSON/empty all return 200 pages built from src/data; slow10 mode made /search take ~10s; catch block is empty.

#### Evidence

- logs/api-modes.json
- src review
- see bug

#### Recommended solution

Surface an error state or cached last-good data, log/alert failures, add negative caching or a short timeout.

#### Retest status

PENDING

---

### BUG-037 — (Unverified, intermittent) /category/fashion returned HTTP 404 on freshly started production servers for ~25 minutes, then stopped

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: STATE-017/NAV-018, STATE-017
- Environment: Local production build (http://localhost:3100)
- Page URL: /category/fashion
- Component: unknown (category route, prerender/runtime cache)
- File path: unknown (category route
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Intermittent (not reproducible after ~18:20)
- Preconditions: None

#### Steps to reproduce

1. Start a fresh `next start`, request /category/fashion (17:50-18:16 BST run); later runs after ~18:20 do not reproduce.

#### Expected behaviour

The page/feature should satisfy the requirement behind STATE-017/NAV-018. Re-test on the real deployment target; add a post-deploy smoke test for all 16 category URLs. would bring it into line.

#### Actual behaviour

Observed: ~12 fresh `next start` instances (17:50-18:16) returned 404 for /category/fashion (and ?sort=newest) while /category/electronics etc. returned 200; from ~18:20, 12 further fresh instances returned 200 in all start orders. HYPOTHESIS ONLY (not verified): time-dependent revalidation of prerendered output.

#### Business impact

If real, the Fashion category would be unreachable on a cold server instance. Cause not found: getCategoryBySlug is a static lookup and the build artefact status is 200.

#### Root cause

UNVERIFIED — Observed: ~12 fresh `next start` instances (17:50-18:16) returned 404 for /category/fashion (and ?sort=newest) while /category/electronics etc. returned 200; from ~18:20, 12 further fresh instances returned 200 in all start orders. HYPOTHESIS ONLY (not verified): time-dependent revalidation of prerendered output.

#### Evidence

- logs/api-modes.json, logs/server-dbg-*.log

#### Recommended solution

Re-test on the real deployment target; add a post-deploy smoke test for all 16 category URLs.

#### Retest status

PENDING

---

### BUG-038 — No fallback when product images fail to load

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: STATE-008/009, STATE-008, STATE-009, EDGE-029
- Environment: Local production build (http://localhost:3100)
- Page URL: /, /category/*, /product/*
- Component: product-card.tsx, product-gallery.tsx, home-showcase
- File path: product-card.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /, /category/*, /product/* (any matching route).
2. Perform the check described in: Verified by aborting /_next/image: no onError placeholder in product-card.tsx.

#### Expected behaviour

The page/feature should satisfy the requirement behind STATE-008/009. Add onError placeholder or a neutral background with icon. would bring it into line.

#### Actual behaviour

Verified by aborting /_next/image: no onError placeholder in product-card.tsx.

#### Business impact

With /_next/image failing, 23/41 images on home and 14/14 on a category page render as empty/broken boxes; category-card images have alt='' so nothing is announced or shown.

#### Root cause

Verified: Verified by aborting /_next/image: no onError placeholder in product-card.tsx.

#### Evidence

- screenshots/state-broken-images-home.png
- screenshots/state-broken-images-category.png
- screenshots/state-broken-images-product.png

#### Recommended solution

Add onError placeholder or a neutral background with icon.

#### Retest status

PENDING

---

### BUG-039 — No offline support or message

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: STATE-013, UX-010
- Environment: Local production build (http://localhost:3100)
- Page URL: all
- Component: app shell
- File path: app shell
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open all.
2. Perform the check described in: Verified with Playwright offline mode.

#### Expected behaviour

The page/feature should satisfy the requirement behind STATE-013. Optional: service worker offline fallback. would bring it into line.

#### Actual behaviour

Verified with Playwright offline mode.

#### Business impact

Offline navigation to an unvisited page lands on the browser's dinosaur page; no service worker/offline page.

#### Root cause

Verified: Verified with Playwright offline mode.

#### Evidence

- screenshots/state-offline-nav.png
- screenshots/, logs/journey.json

#### Recommended solution

Optional: service worker offline fallback.

#### Retest status

PENDING

---

### BUG-040 — Malformed percent-encoding returns a plain-text HTTP 500

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: STATE-023/SEC-016, STATE-023, DEV-008
- Environment: Local production build (http://localhost:3100)
- Page URL: /category/%ZZ, /product/%E0%A4%A
- Component: Next.js routing
- File path: Next.js routing
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /category/%ZZ, /product/%E0%A4%A.
2. Perform the check described in: Verified: both return 500 text/plain.

#### Expected behaviour

The page/feature should satisfy the requirement behind STATE-023/SEC-016. Normalise/validate params or catch in middleware to return 404/400. would bring it into line.

#### Actual behaviour

Verified: both return 500 text/plain.

#### Business impact

Bad URLs produce 500 (noise in monitoring, no branded page). No stack trace leaked.

#### Root cause

Verified: Verified: both return 500 text/plain.

#### Evidence

- logs/state2.json
- logs/crawl.json, logs/dev-net.json, logs/devcheck.json

#### Recommended solution

Normalise/validate params or catch in middleware to return 404/400.

#### Retest status

PENDING

---

### BUG-041 — Layout shift 0.157 on home under Slow-4G + 4x CPU (mobile)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: STATE-024/PERF-005, STATE-024, PERF-028
- Environment: Local production build (http://localhost:3100)
- Page URL: /
- Component: home page
- File path: home page
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /.
2. Perform the check described in: Measured with CDP throttling (400kbps, 400ms RTT, 4x CPU): cls 0.1566, FCP 4.4s, LCP 7.2s, load 14.4s. Shifting element not isolated.

#### Expected behaviour

The page/feature should satisfy the requirement behind STATE-024/PERF-005. Reserve space for hero/rail images and font swap; investigate with a trace. would bring it into line.

#### Actual behaviour

Measured with CDP throttling (400kbps, 400ms RTT, 4x CPU): cls 0.1566, FCP 4.4s, LCP 7.2s, load 14.4s. Shifting element not isolated.

#### Business impact

CLS above the 0.1 target for slow mobile users (0.00 on normal network).

#### Root cause

UNVERIFIED — Measured with CDP throttling (400kbps, 400ms RTT, 4x CPU): cls 0.1566, FCP 4.4s, LCP 7.2s, load 14.4s. Shifting element not isolated.

#### Evidence

- logs/state2.json

#### Recommended solution

Reserve space for hero/rail images and font swap; investigate with a trace.

#### Retest status

PENDING

---

### BUG-042 — Content freshness relies on time only (1h revalidate, 24h stale-while-revalidate); no on-demand invalidation

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: API-019
- Environment: Local production build (http://localhost:3100)
- Page URL: all cached pages
- Component: catalog cache (use cache + cacheLife('hours'))
- File path: catalog cache (use cache + cacheLife('hours'))
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open all cached pages.
2. Perform the check described in: Verified Cache-Control: s-maxage=3600, stale-while-revalidate=82800 and no revalidateTag/path usage.

#### Expected behaviour

The page/feature should satisfy the requirement behind API-019. Add tag-based revalidation when the real backend exists. would bring it into line.

#### Actual behaviour

Verified Cache-Control: s-maxage=3600, stale-while-revalidate=82800 and no revalidateTag/path usage.

#### Business impact

Price/stock changes can take up to an hour (and CDN SWR up to a day) to appear.

#### Root cause

Verified: Verified Cache-Control: s-maxage=3600, stale-while-revalidate=82800 and no revalidateTag/path usage.

#### Evidence

- logs/api-net.json

#### Recommended solution

Add tag-based revalidation when the real backend exists.

#### Retest status

PENDING

---

### BUG-043 — Every page loads 10 webfont files (5 weights x 2 subsets) and ~18 route prefetches

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: API-010/PERF-016, API-010
- Environment: Local production build (http://localhost:3100)
- Page URL: all
- Component: src/app/layout.tsx (Hind_Siliguri weights 300-700)
- File path: src/app/layout.tsx (Hind_Siliguri weights 300-700)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open all.
2. Perform the check described in: Measured: 10 font requests, 22 scripts, 18 RSC prefetches on home (79 total requests).

#### Expected behaviour

The page/feature should satisfy the requirement behind API-010/PERF-016. Drop unused weights (e.g. 300) and consider preload tuning. would bring it into line.

#### Actual behaviour

Measured: 10 font requests, 22 scripts, 18 RSC prefetches on home (79 total requests).

#### Business impact

Extra requests on first load, especially on mobile.

#### Root cause

Verified: Measured: 10 font requests, 22 scripts, 18 RSC prefetches on home (79 total requests).

#### Evidence

- logs/api-net.json

#### Recommended solution

Drop unused weights (e.g. 300) and consider preload tuning.

#### Retest status

- RESOLVED 2026-12-23 (A07, TL decision on owner request): font switched to Anek Bangla (variable, wght 100-800). First load now fetches 2 woff2 files (198.8 KB) instead of 8 (187.7 KB); weight 800 is a real face. Route prefetches unchanged (not part of the font fix). Details: engineering/PERFORMANCE_REPORT.md, Font section.

PENDING

---

### BUG-044 — Cart/wishlist do not sync between open tabs

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: EDGE-006
- Environment: Local production build (http://localhost:3100)
- Page URL: all
- Component: stores (zustand persist)
- File path: stores (zustand persist)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: At least one item in the cart

#### Steps to reproduce

1. Open all.
2. Perform the check described in: Verified with two tabs in one context.

#### Expected behaviour

The page/feature should satisfy the requirement behind EDGE-006. Listen to the storage event or use persist.rehydrate on focus. would bring it into line.

#### Actual behaviour

Verified with two tabs in one context.

#### Business impact

A second tab shows an empty cart/'০টি' badge after the first tab added an item, until it is reloaded.

#### Root cause

Verified: Verified with two tabs in one context.

#### Evidence

- logs/edge-b.json

#### Recommended solution

Listen to the storage event or use persist.rehydrate on focus.

#### Retest status

PENDING

---

### BUG-045 — Image lightbox dialog is taller than a landscape phone viewport (top -4px, bottom 380px of 375px)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: EDGE-022
- Environment: Local production build (http://localhost:3100)
- Page URL: /product/*
- Component: src/components/ui/dialog.tsx / product-gallery.tsx
- File path: src/components/ui/dialog.tsx / product-gallery.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: 812x375 (landscape)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /product/* (any matching route).
2. Perform the check described in: Verified at 812x375: dialog 384px tall, fixed and centred, fits=false.

#### Expected behaviour

The page/feature should satisfy the requirement behind EDGE-022. Use max-h-[90dvh] with overflow-auto. would bring it into line.

#### Actual behaviour

Verified at 812x375: dialog 384px tall, fixed and centred, fits=false.

#### Business impact

On a phone rotated to landscape the dialog's top/bottom (including the close control) are clipped and the dialog does not scroll.

#### Root cause

Verified: Verified at 812x375: dialog 384px tall, fixed and centred, fits=false.

#### Evidence

- screenshots/edge-rotate-modal-812x375.png

#### Recommended solution

Use max-h-[90dvh] with overflow-auto.

#### Retest status

PENDING

---

### BUG-046 — Hard-coded flash-sale end (2026-12-31) and coupon expiry: sale stays displayed as live at 00:00:00 after it ends; all demo coupons die the same day

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: EDGE-031/AI-021/AI-023, EDGE-031, AI-023, UX-002
- Environment: Local production build (http://localhost:3100)
- Page URL: / (flash sale), /cart
- Component: src/config/navigation.ts FLASH_SALE_ENDS_AT, src/data/coupons.ts
- File path: src/config/navigation.ts FLASH_SALE_ENDS_AT
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Mock the clock to 2026-12-31T18:00:30Z (2027-01-01 00:00:30 +06).
2. Open / and apply coupon BAJAR10 in /cart.

#### Expected behaviour

The page/feature should satisfy the requirement behind EDGE-031/AI-021/AI-023. Source promotions from the backend; hide the section after its end; remove invented urgency. would bring it into line.

#### Actual behaviour

Verified with a mocked clock: 2026-12-31 23:59:30 +06 valid with 25s left; 00:00:30 next day timer 00:00:00 and section still rendered; coupon rejected.

#### Business impact

From 1 Jan 2027 the 'ফ্ল্যাশ সেল' section still shows discounted products under a 00:00:00 timer, and BAJAR10/GIFT200/FREESHIP report 'মেয়াদ শেষ'. The countdown is also an invented deadline (urgency not backed by a real promotion).

#### Root cause

Verified: Verified with a mocked clock: 2026-12-31 23:59:30 +06 valid with 25s left; 00:00:30 next day timer 00:00:00 and section still rendered; coupon rejected.

#### Evidence

- logs/edge-c.json
- see bug
- screenshots/, logs/journey.json

#### Recommended solution

Source promotions from the backend; hide the section after its end; remove invented urgency.

#### Retest status

PENDING

---

### BUG-047 — JSON-LD injected with plain JSON.stringify (no '<' escaping) from API-sourced strings

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: SEC-008/CODE, SEO-018, SEC-008
- Environment: Local production build (http://localhost:3100)
- Page URL: /product/*
- Component: src/app/(shop)/product/[slug]/page.tsx:182
- File path: src/app/(shop)/product/[slug]/page.tsx:182
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /product/* (any matching route).
2. Perform the check described in: Verified in source: dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}.

#### Expected behaviour

The page/feature should satisfy the requirement behind SEC-008/CODE. Escape: JSON.stringify(data).replace(/</g, '\\u003c'). would bring it into line.

#### Actual behaviour

Verified in source: dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}.

#### Business impact

A product title/description containing '</script>' would break out of the script block (stored XSS vector if the catalogue is ever user-influenced). Today the source is a public demo API.

#### Root cause

Verified: Verified in source: dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}.

#### Evidence

- src/app/(shop)/product/[slug]/page.tsx:182
- page.tsx:182

#### Recommended solution

Escape: JSON.stringify(data).replace(/</g, '\\u003c').

#### Retest status

PENDING

---

### BUG-048 — No security response headers (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy); X-Powered-By exposed

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: SEC-021
- Environment: Local production build (http://localhost:3100)
- Page URL: all
- Component: next.config.ts (no headers())
- File path: next.config.ts (no headers())
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open all.
2. Perform the check described in: Verified by curl -I on / and the API route: none of these headers present; X-Powered-By: Next.js present.

#### Expected behaviour

The page/feature should satisfy the requirement behind SEC-021. Add headers() in next.config.ts and poweredByHeader:false. would bring it into line.

#### Actual behaviour

Verified by curl -I on / and the API route: none of these headers present; X-Powered-By: Next.js present.

#### Business impact

Clickjacking and MIME-sniffing protections absent; framework disclosed.

#### Root cause

Verified: Verified by curl -I on / and the API route: none of these headers present; X-Powered-By: Next.js present.

#### Evidence

- curl output (this run)

#### Recommended solution

Add headers() in next.config.ts and poweredByHeader:false.

#### Retest status

PENDING

---

### BUG-049 — Search pages share one static title regardless of query

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: SEO-001/016, SEO-001, SEO-016
- Environment: Local production build (http://localhost:3100)
- Page URL: /search?q=*
- Component: src/app/(shop)/search/page.tsx
- File path: src/app/(shop)/search/page.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /search?q=* (any matching route).
2. Perform the check described in: Verified on 3 search URLs.

#### Expected behaviour

The page/feature should satisfy the requirement behind SEO-001/016. Query-specific title or noindex search results. would bring it into line.

#### Actual behaviour

Verified on 3 search URLs.

#### Business impact

'পণ্য খুঁজুন | ক্রয়বেলা' on every search URL (these should usually be noindex).

#### Root cause

Verified: Verified on 3 search URLs.

#### Evidence

- logs/crawl.json

#### Recommended solution

Query-specific title or noindex search results.

#### Retest status

PENDING

---

### BUG-050 — 13 routes reuse the site-wide default meta description (home, login, register, forgot-password, account/*, checkout/success)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: SEO-002
- Environment: Local production build (http://localhost:3100)
- Page URL: multiple
- Component: page metadata
- File path: page metadata
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: Simulated signed-in customer (any credentials)

#### Steps to reproduce

1. Open multiple.
2. Perform the check described in: Verified: 21 unique descriptions across 35 routes.

#### Expected behaviour

The page/feature should satisfy the requirement behind SEO-002. Page-specific descriptions or noindex on private pages. would bring it into line.

#### Actual behaviour

Verified: 21 unique descriptions across 35 routes.

#### Business impact

Duplicate descriptions on thin pages; private pages should be noindex anyway.

#### Root cause

Verified: Verified: 21 unique descriptions across 35 routes.

#### Evidence

- logs/crawl.json

#### Recommended solution

Page-specific descriptions or noindex on private pages.

#### Retest status

PENDING

---

### BUG-051 — No canonical URLs and no noindex on private/duplicate pages (cart, checkout, account, wishlist, login, ?sort/?page variants)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: SEO-006/020/014, SEO-006, SEO-020
- Environment: Local production build (http://localhost:3100)
- Page URL: all
- Component: metadata
- File path: metadata
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: Simulated signed-in customer (any credentials)

#### Steps to reproduce

1. Open all.
2. Perform the check described in: Verified: 0/35 routes have <link rel=canonical>; robots meta noindex appears only on not-found pages.

#### Expected behaviour

The page/feature should satisfy the requirement behind SEO-006/020/014. Add alternates.canonical and robots noindex for private routes. would bring it into line.

#### Actual behaviour

Verified: 0/35 routes have <link rel=canonical>; robots meta noindex appears only on not-found pages.

#### Business impact

Duplicate URLs (?sort=, ?page=99 returning last page) can be indexed; private pages rely only on robots.txt Disallow, which does not prevent indexing of linked URLs.

#### Root cause

Verified: Verified: 0/35 routes have <link rel=canonical>; robots meta noindex appears only on not-found pages.

#### Evidence

- logs/crawl.json
- logs/func-b.json

#### Recommended solution

Add alternates.canonical and robots noindex for private routes.

#### Retest status

PENDING

---

### BUG-052 — Open Graph/Twitter tags only on product pages; home, categories and content pages have none

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: SEO-007/008/009, SEO-007, SEO-008, SEO-009, CODE-033
- Environment: Local production build (http://localhost:3100)
- Page URL: /, /category/*, /about …
- Component: metadata
- File path: metadata
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /, /category/*, /about … (any matching route).
2. Perform the check described in: Verified: og:title present on 5/5 sampled product pages and 0 of 26 other indexable pages.

#### Expected behaviour

The page/feature should satisfy the requirement behind SEO-007/008/009. Set openGraph defaults in the root layout metadata. would bring it into line.

#### Actual behaviour

Verified: og:title present on 5/5 sampled product pages and 0 of 26 other indexable pages.

#### Business impact

Shared links show no title/description/image preview for the home page and categories.

#### Root cause

Verified: Verified: og:title present on 5/5 sampled product pages and 0 of 26 other indexable pages.

#### Evidence

- logs/crawl.json

#### Recommended solution

Set openGraph defaults in the root layout metadata.

#### Retest status

PENDING

---

### BUG-053 — Product-card images have empty alt text

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: SEO-025/A11Y-003, SEO-025, A11Y-003
- Environment: Local production build (http://localhost:3100)
- Page URL: lists
- Component: product-card.tsx
- File path: product-card.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open lists.
2. Perform the check described in: Verified alt='' on category-page images.

#### Expected behaviour

The page/feature should satisfy the requirement behind SEO-025/A11Y-003. Keep alt='' only if the image link is aria-hidden, else add product name. would bring it into line.

#### Actual behaviour

Verified alt='' on category-page images.

#### Business impact

Search engines and screen readers get no image description from listing cards (the card's link text carries the name).

#### Root cause

Verified: Verified alt='' on category-page images.

#### Evidence

- logs/product.html, logs/state2.json
- logs/product.html

#### Recommended solution

Keep alt='' only if the image link is aria-hidden, else add product name.

#### Retest status

PENDING

---

### BUG-054 — Customer PII (phone, address, order history) stays in localStorage after logout

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: SEC-005/013, SEC-005, JOURNEY-033
- Environment: Local production build (http://localhost:3100)
- Page URL: all
- Component: stores/orders-store.ts, auth-store.ts
- File path: stores/orders-store.ts
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: Simulated signed-in customer (any credentials)

#### Steps to reproduce

1. Open all.
2. Perform the check described in: Verified: after logout bajarplus-orders still holds phone and address (3,140 bytes); auth user cleared.

#### Expected behaviour

The page/feature should satisfy the requirement behind SEC-005/013. Clear/scope orders by customer on logout; store PII server-side. would bring it into line.

#### Actual behaviour

Verified: after logout bajarplus-orders still holds phone and address (3,140 bytes); auth user cleared.

#### Business impact

On a shared device the next person can read the previous customer's phone number and delivery address from localStorage (and the orders page).

#### Root cause

Verified: Verified: after logout bajarplus-orders still holds phone and address (3,140 bytes); auth user cleared.

#### Evidence

- sec-browser.cjs output
- logs/forms-c.json

#### Recommended solution

Clear/scope orders by customer on logout; store PII server-side.

#### Retest status

PENDING

---

### BUG-055 — Storefront catalogue is a public demo feed with prices derived from a placeholder USD→BDT rate of 120

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: AI-006/AI-007, AI-006, AI-007, LANG-021, LANG-028
- Environment: Local production build (http://localhost:3100)
- Page URL: all product pages
- Component: src/services/remote/dummyjson.ts (USD_TO_BDT = 120)
- File path: src/services/remote/dummyjson.ts (USD_TO_BDT = 120)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Compare any product page with https://dummyjson.com/products?limit=200.
2. Read USD_TO_BDT in src/services/remote/dummyjson.ts.

#### Expected behaviour

The page/feature should satisfy the requirement behind AI-006/AI-007. Replace with the real catalogue/pricing via the NestJS backend. would bring it into line.

#### Actual behaviour

Verified in source and feed: 194 DummyJSON demo products, rating/reviews from the feed (English reviews), price = round(usd*120/10)*10.

#### Business impact

Every product (iPhone X, Rolex, etc.), price, rating and review shown to shoppers is demo data; prices are not real business prices.

#### Root cause

Verified: Verified in source and feed: 194 DummyJSON demo products, rating/reviews from the feed (English reviews), price = round(usd*120/10)*10.

#### Evidence

- see bug
- logs/lang.json

#### Recommended solution

Replace with the real catalogue/pricing via the NestJS backend.

#### Retest status

PENDING

---

### BUG-056 — Fabricated testimonials and unverified business claims shown as fact

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: AI-021/022/023, AI-021, AI-022, UX-007, UX-019
- Environment: Local production build (http://localhost:3100)
- Page URL: /, /about, footer, /product/*
- Component: components/home/testimonials.tsx, config/site.ts stats, trust-bar, announcement-bar, policies
- File path: components/home/testimonials.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open / and scroll to 'গ্রাহকরা কী বলছেন'.
2. Read src/components/home/testimonials.tsx and config/site.ts stats.

#### Expected behaviour

The page/feature should satisfy the requirement behind AI-021/022/023. Remove or replace with real, consented testimonials; confirm every policy/claim with the business before launch. would bring it into line.

#### Actual behaviour

Verified: TESTIMONIALS constant with 3 invented people; stats array marked placeholder in config; claims hard-coded in 6 components.

#### Business impact

Three named customers with cities and quotes are invented; '৬৪ জেলা ডেলিভারির আওতা', 'ঢাকায় ২৪ ঘণ্টায় পৌঁছে যাবে', '৭ দিনের রিটার্ন', free-delivery threshold and delivery ETAs are unverified commitments.

#### Root cause

Verified: Verified: TESTIMONIALS constant with 3 invented people; stats array marked placeholder in config; claims hard-coded in 6 components.

#### Evidence

- see bug
- screenshots/, logs/journey.json
- logs/ui-extra.json

#### Recommended solution

Remove or replace with real, consented testimonials; confirm every policy/claim with the business before launch.

#### Retest status

PENDING

---

### BUG-057 — Privacy policy, terms and return policy are generated copy that needs legal review

- Priority: P2 (Medium), release decision: REVIEW
- Severity: Medium
- Related test ID: AI-027
- Environment: Local production build (http://localhost:3100)
- Page URL: /privacy-policy, /terms, /return-policy
- Component: app/(shop)/*policy*, terms
- File path: app/(shop)/*policy*
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /privacy-policy, /terms, /return-policy and compare with the owner's actual policies.

#### Expected behaviour

The page/feature should satisfy the requirement behind AI-027. Replace with reviewed legal text. would bring it into line.

#### Actual behaviour

Verified: authored in the codebase, not from a business document; no review marker beyond a date constant.

#### Business impact

Pages (~4 KB each) state data-handling, returns and delivery terms the business has not approved.

#### Root cause

Verified: Verified: authored in the codebase, not from a business document; no review marker beyond a date constant.

#### Evidence

- see bug

#### Recommended solution

Replace with reviewed legal text.

#### Retest status

PENDING

---

### BUG-058 — Dead code and redundant dependencies

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: CODE-012/013/015, AI-015/016, CODE-012, CODE-013, CODE-015, AI-015, AI-016
- Environment: Local production build (http://localhost:3100)
- Page URL: repo
- Component: src/components/home/product-section.tsx (duplicate of product-showcase), shared/category-card.tsx, ui/badge|card|separator|tabs, public/next|vercel|file|globe|window.svg; deps cn + clsx, next-themes without provider
- File path: src/components/home/product-section.tsx (duplicate of product-showcase)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open repo.
2. Perform the check described in: Verified by import scan (6 unimported files) and public/ listing.

#### Expected behaviour

The page/feature should satisfy the requirement behind CODE-012/013/015, AI-015/016. Remove unused files/assets; drop one of cn/clsx. would bring it into line.

#### Actual behaviour

Verified by import scan (6 unimported files) and public/ listing.

#### Business impact

Maintenance noise; template SVGs ship in /public.

#### Root cause

Verified: Verified by import scan (6 unimported files) and public/ listing.

#### Evidence

- import scan
- import scan, ls public
- see bug

#### Recommended solution

Remove unused files/assets; drop one of cn/clsx.

#### Retest status

PENDING

---

### BUG-059 — LCP image is lazy-loaded and not prioritised (mobile LCP 3.4s home, 3.2s category, 2.56s product vs 2.5s target)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: PERF-003/014, PERF-001, PERF-003, PERF-014
- Environment: Local production build (http://localhost:3100)
- Page URL: /, /category/*, /product/*
- Component: hero-carousel.tsx, product-card.tsx, product-gallery.tsx (next/image)
- File path: hero-carousel.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /, /category/*, /product/* (any matching route).
2. Perform the check described in: Verified: Lighthouse lcp-discovery-insight 'fetchpriority=high should be applied'; DOM check shows 8 above-the-fold images with loading=lazy on /category/fashion and 0 fetchpriority=high images on any tested page.

#### Expected behaviour

The page/feature should satisfy the requirement behind PERF-003/014. Pass priority/fetchPriority='high' to the first hero image and first row of cards. would bring it into line.

#### Actual behaviour

Verified: Lighthouse lcp-discovery-insight 'fetchpriority=high should be applied'; DOM check shows 8 above-the-fold images with loading=lazy on /category/fashion and 0 fetchpriority=high images on any tested page.

#### Business impact

Slow-4G mobile users see the main image late; Lighthouse mobile performance 89 on the home page (target 90).

#### Root cause

Verified: Verified: Lighthouse lcp-discovery-insight 'fetchpriority=high should be applied'; DOM check shows 8 above-the-fold images with loading=lazy on /category/fashion and 0 fetchpriority=high images on any tested page.

#### Evidence

- logs/lighthouse-summary.json (median of 3 runs)
- logs/perf-browser.json

#### Recommended solution

Pass priority/fetchPriority='high' to the first hero image and first row of cards.

#### Retest status

PENDING

---

### BUG-060 — Colour-contrast failures: 11px white text on orange promo badges, .eyebrow promo-400 labels, strikethrough old prices

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: A11Y-008/030, A11Y-030, A11Y-008
- Environment: Local production build (http://localhost:3100)
- Page URL: /, /category/*
- Component: product-card.tsx badge (bg-promo-500), eyebrow utility, price compare text-ink-400
- File path: product-card.tsx badge (bg-promo-500)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /, /category/* (any matching route).
2. Perform the check described in: Verified in Lighthouse color-contrast audit offenders.

#### Expected behaviour

The page/feature should satisfy the requirement behind A11Y-008/030. Darken promo-500/600 or enlarge text; use ink-500+ for struck prices. would bring it into line.

#### Actual behaviour

Verified in Lighthouse color-contrast audit offenders.

#### Business impact

Fails WCAG 1.4.3 for small text; flagged by axe/Lighthouse on every sampled page.

#### Root cause

Verified: Verified in Lighthouse color-contrast audit offenders.

#### Evidence

- logs/a11y.json

#### Recommended solution

Darken promo-500/600 or enlarge text; use ink-500+ for struck prices.

#### Retest status

PENDING

---

### BUG-061 — Heading order: product-card titles are <h3> directly under <h1> on listing pages

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: A11Y-002/SEO-004, A11Y-002
- Environment: Local production build (http://localhost:3100)
- Page URL: /category/*, /search
- Component: product-card.tsx
- File path: product-card.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: At least one item in the cart

#### Steps to reproduce

1. Open /category/*, /search (any matching route).
2. Perform the check described in: Verified: Lighthouse heading-order offender h3.line-clamp-2 in product card.

#### Expected behaviour

The page/feature should satisfy the requirement behind A11Y-002/SEO-004. Use h2 or a configurable heading level. would bring it into line.

#### Actual behaviour

Verified: Lighthouse heading-order offender h3.line-clamp-2 in product card.

#### Business impact

Skipped heading level (axe/Lighthouse heading-order).

#### Root cause

Verified: Verified: Lighthouse heading-order offender h3.line-clamp-2 in product card.

#### Evidence

- logs/a11y.json

#### Recommended solution

Use h2 or a configurable heading level.

#### Retest status

PENDING

---

### BUG-062 — ~52-57 KB unused JavaScript and legacy-JS polyfills; single render-blocking stylesheet

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: PERF-008/031, PERF-008, PERF-010, PERF-031
- Environment: Local production build (http://localhost:3100)
- Page URL: all
- Component: bundle
- File path: bundle
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open all.
2. Perform the check described in: Lighthouse unused-javascript (score 0.5), legacy-javascript-insight (0.5), render-blocking-insight (0.5).

#### Expected behaviour

The page/feature should satisfy the requirement behind PERF-008/031. Review shared chunks; set modern browserslist target. would bring it into line.

#### Actual behaviour

Lighthouse unused-javascript (score 0.5), legacy-javascript-insight (0.5), render-blocking-insight (0.5).

#### Business impact

Minor extra transfer/parse cost.

#### Root cause

Verified: Lighthouse unused-javascript (score 0.5), legacy-javascript-insight (0.5), render-blocking-insight (0.5).

#### Evidence

- logs/lighthouse-summary.json (median of 3 runs)

#### Recommended solution

Review shared chunks; set modern browserslist target.

#### Retest status

PENDING

---

### BUG-063 — Image lightbox does not contain focus (Tab leaves the dialog; page behind not inert; aria-modal absent)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: A11Y-014
- Environment: Local production build (http://localhost:3100)
- Page URL: /product/*
- Component: src/components/product/product-gallery.tsx + ui/dialog.tsx
- File path: src/components/product/product-gallery.tsx + ui/dialog.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /product/* (any matching route).
2. Perform the check described in: Verified: dialog has one focusable (Close); the next Tab moved to elements outside the dialog; aria-modal null. The address dialog and mobile menu do contain focus (14/14, 22/25).

#### Expected behaviour

The page/feature should satisfy the requirement behind A11Y-014. Make the lightbox a modal Dialog (focus trap) or add the image/controls as focusables. would bring it into line.

#### Actual behaviour

Verified: dialog has one focusable (Close); the next Tab moved to elements outside the dialog; aria-modal null. The address dialog and mobile menu do contain focus (14/14, 22/25).

#### Business impact

Keyboard users can tab out of an open image dialog into the page behind it.

#### Root cause

Verified: Verified: dialog has one focusable (Close); the next Tab moved to elements outside the dialog; aria-modal null. The address dialog and mobile menu do contain focus (14/14, 22/25).

#### Evidence

- logs/a11y2 output

#### Recommended solution

Make the lightbox a modal Dialog (focus trap) or add the image/controls as focusables.

#### Retest status

PENDING

---

### BUG-064 — Layout overflows horizontally and clips text when the root font size is 200% (WCAG 1.4.4 proxy)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: A11Y-019
- Environment: Local production build (http://localhost:3100)
- Page URL: /, /product/*, /checkout, /contact
- Component: global layout (rem-based widths)
- File path: global layout (rem-based widths)
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open /, /product/*, /checkout, /contact (any matching route).
2. Perform the check described in: Measured with html{font-size:200%}: scrollWidth > clientWidth on 4/4 pages; 5-6 clipped text nodes on home/product. Proxy method; not a real browser text-size setting.

#### Expected behaviour

The page/feature should satisfy the requirement behind A11Y-019. Review fixed-width/rem containers (header, hero) at large text sizes. would bring it into line.

#### Actual behaviour

Measured with html{font-size:200%}: scrollWidth > clientWidth on 4/4 pages; 5-6 clipped text nodes on home/product. Proxy method; not a real browser text-size setting.

#### Business impact

Users who raise their default text size may get horizontal scrolling and clipped text. (Browser-zoom reflow down to 320px passes.)

#### Root cause

Verified: Measured with html{font-size:200%}: scrollWidth > clientWidth on 4/4 pages; 5-6 clipped text nodes on home/product. Proxy method; not a real browser text-size setting.

#### Evidence

- logs/a11y.json

#### Recommended solution

Review fixed-width/rem containers (header, hero) at large text sizes.

#### Retest status

PENDING

---

### BUG-065 — Form control borders have ~1.2:1 contrast against the page (WCAG 1.4.11 needs 3:1)

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: A11Y-009
- Environment: Local production build (http://localhost:3100)
- Page URL: forms
- Component: ui/input.tsx, select, textarea
- File path: ui/input.tsx
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: At least one item in the cart

#### Steps to reproduce

1. Open forms.
2. Perform the check described in: Computed border rgb(223,219,211) vs page background rgb(236,238,232): ratio 1.18.

#### Expected behaviour

The page/feature should satisfy the requirement behind A11Y-009. Use a darker border (e.g. ink-400/500) for controls. would bring it into line.

#### Actual behaviour

Computed border rgb(223,219,211) vs page background rgb(236,238,232): ratio 1.18.

#### Business impact

Input boundaries are hard to see for low-vision users (fields are white on a light page).

#### Root cause

Verified: Computed border rgb(223,219,211) vs page background rgb(236,238,232): ratio 1.18.

#### Evidence

- logs/a11y.json

#### Recommended solution

Use a darker border (e.g. ink-400/500) for controls.

#### Retest status

PENDING

---

### BUG-066 — An order placed as a guest is not linked to the account after the customer logs in

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: SHOP-030/JOURNEY-017, SHOP-030, JOURNEY-017
- Environment: Local production build (http://localhost:3100)
- Page URL: /account/orders
- Component: stores/orders-store.ts, auth-store.ts
- File path: stores/orders-store.ts
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: Simulated signed-in customer (any credentials)

#### Steps to reproduce

1. Open /account/orders.
2. Perform the check described in: Verified: order stored with customerId 'guest'; unchanged after login; /account/orders shows 2 seeded orders only.

#### Expected behaviour

The page/feature should satisfy the requirement behind SHOP-030/JOURNEY-017. Attach guest orders to the account on login (match by email/phone) once a backend exists. would bring it into line.

#### Actual behaviour

Verified: order stored with customerId 'guest'; unchanged after login; /account/orders shows 2 seeded orders only.

#### Business impact

Customer orders as guest, signs in with the same email, and 'My orders' does not list it (only seeded demo orders). The order is reachable only through track-order.

#### Root cause

Verified: Verified: order stored with customerId 'guest'; unchanged after login; /account/orders shows 2 seeded orders only.

#### Evidence

- logs/journey.json

#### Recommended solution

Attach guest orders to the account on login (match by email/phone) once a backend exists.

#### Retest status

PENDING

---

### BUG-067 — No component/E2E/accessibility tests, no CI configuration, no stable test selectors (data-testid)

- Priority: P4 (Enhancement), release decision: FUTURE
- Severity: Enhancement
- Related test ID: AUTO-002/019/020, AUTO-002, AUTO-019, AUTO-020
- Environment: Local production build (http://localhost:3100)
- Page URL: repo
- Component: tests/, repo root
- File path: tests/
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open repo.
2. Perform the check described in: Verified: tests/ holds 6 vitest files; no .github/workflows, no playwright config.

#### Expected behaviour

The page/feature should satisfy the requirement behind AUTO-002/019/020. Adopt the qa-reports scripts as a Playwright suite, add data-testid for critical controls, add CI. would bring it into line.

#### Actual behaviour

Verified: tests/ holds 6 vitest files; no .github/workflows, no playwright config.

#### Business impact

Only 59 unit tests exist; regressions (e.g. BUG-002 from the mobile tab bar) are not caught. QA scripts in qa-reports/ rely on Bengali text and aria labels and had to work around hidden duplicate DOM from retained routes.

#### Root cause

Verified: Verified: tests/ holds 6 vitest files; no .github/workflows, no playwright config.

#### Evidence

- repo inspection
- qa-reports/tests

#### Recommended solution

Adopt the qa-reports scripts as a Playwright suite, add data-testid for critical controls, add CI.

#### Retest status

PENDING

---

### BUG-068 — No error monitoring, analytics, rollback procedure or deployment documentation; README is the create-next-app template

- Priority: P3 (Low), release decision: DEFER
- Severity: Low
- Related test ID: DEPLOY-011/012/016/023/025, DEPLOY-012, DEPLOY-016, DEPLOY-023, DEPLOY-025
- Environment: Local production build (http://localhost:3100)
- Page URL: repo
- Component: repo root
- File path: repo root
- Relevant line numbers: see component
- Browser: Chrome 159
- Viewport: All tested (375, 768, 1440)
- Reproduction frequency: Always (deterministic)
- Preconditions: None

#### Steps to reproduce

1. Open repo.
2. Perform the check described in: Verified: no Sentry/analytics packages; README unchanged from template; no deploy config.

#### Expected behaviour

The page/feature should satisfy the requirement behind DEPLOY-011/012/016/023/025. Add monitoring, a release checklist and README. would bring it into line.

#### Actual behaviour

Verified: no Sentry/analytics packages; README unchanged from template; no deploy config.

#### Business impact

Production failures (including the silent catalogue fallback, BUG-036) would go unnoticed; no documented release/rollback path.

#### Root cause

Verified: Verified: no Sentry/analytics packages; README unchanged from template; no deploy config.

#### Evidence

- package.json
- README.md
- repo inspection

#### Recommended solution

Add monitoring, a release checklist and README.

#### Retest status

PENDING

---

