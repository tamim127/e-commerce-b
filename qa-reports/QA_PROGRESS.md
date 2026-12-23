# QA PROGRESS

Updated: 2026-12-21T12:55:54.007Z
Current phase/step: COMPLETE — all 26 phases executed; final report generated
Last recorded test instance: REG-020-GIT-DIFF
Environment: Local production build, `next start -p 3100`

## Instance counts (every executed test instance)
| Status | Count |
|---|---:|
| PASS | 2081 |
| FAIL | 367 |
| BLOCKED | 127 |
| NOT_TESTED | 32 |
| N/A | 173 |
| PENDING | 0 |
| IN_PROGRESS | 0 |
| **Total instances** | 2780 |

## Checklist items (base IDs, 787 total)
- Still PENDING (no instance recorded): 0
- With a FAIL instance: 162
- PASS (all executed instances): 422
- PASS with some blocked/not-tested variants: 16
- BLOCKED: 50
- NOT_TESTED: 10
- N/A: 127

## Open bugs
- BUG-001 [P3] eslint 10 violates peer ranges of eslint-config-next's plugins (npm ls exit 1)
- BUG-002 [P3] Mobile tab bar covers the footer's copyright line at the bottom of every page (375px)
- BUG-004 [P3] Max-price filter placeholder is clipped (79px text in 47px field)
- BUG-008 [P3] Flash-sale countdown unit labels are 10px
- BUG-011 [P4] Hero price chip edge touches carousel controls at 1440px
- BUG-012 [P4] /favicon.ico returns 404
- BUG-010 [P2] Placeholder business details are displayed to users
- BUG-015 [P2] Hero carousel swipe never fires on touch devices (touch-action: auto -> pointercancel)
- BUG-016 [P3] 'Enlarge image' lightbox is smaller (352px) than the inline product image (670px)
- BUG-017 [P3] Hero CTA is below the fold on 320x568 and fixed chrome takes ~40% of a small phone screen
- BUG-018 [P3] Browser Back does not restore scroll position
- BUG-019 [P3] Global 404 page renders without site header/footer/search
- BUG-020 [P3] Desktop category nav has no active-page indicator
- BUG-021 [P4] Footer phone/email are plain text, not tel:/mailto: links
- BUG-022 [P4] Search results page does not show the current query in the search box
- BUG-023 [P3] Very long unbroken search term overflows the page horizontally
- BUG-024 [P4] Search suggestions list needs two Escape presses to close
- BUG-025 [P4] Home tabs ignore Home/End keys
- BUG-026 [P4] 'Clear all' in cart and wishlist runs immediately with no confirmation or undo
- BUG-027 [P4] Dismissed announcement bar reappears on every reload/page load
- BUG-028 [P4] Submitting an empty/whitespace search gives no feedback
- BUG-009 [P1] All server-facing flows are simulated: login/register accept anything, contact/newsletter/forgot-password/checkout only fake success
- BUG-029 [P3] Phone validation rejects +880 format, Bengali digits and separators
- BUG-030 [P3] Form fields lack required/aria-required/aria-describedby; some error messages have no id
- BUG-031 [P2] Seeded demo orders (BP-261201-1001, BP-261210-2044) appear in every browser's order history and track-order
- BUG-032 [P4] No maximum length on name fields (500 chars accepted)
- BUG-033 [P3] No spam/abuse protection on public forms
- BUG-034 [P4] Latin digit '2' in order-success summary ('পণ্যের সংখ্যা 2 টি')
- BUG-035 [P3] One malformed API record discards the whole remote catalogue (mapper not null-safe)
- BUG-036 [P2] API failure/empty feed silently replaced by bundled sample catalogue; no circuit breaker (each uncached request waits up to 8s)
- BUG-037 [P2] (Unverified, intermittent) /category/fashion returned HTTP 404 on freshly started production servers for ~25 minutes, then stopped
- BUG-038 [P3] No fallback when product images fail to load
- BUG-039 [P4] No offline support or message
- BUG-040 [P3] Malformed percent-encoding returns a plain-text HTTP 500
- BUG-041 [P3] Layout shift 0.157 on home under Slow-4G + 4x CPU (mobile)
- BUG-005 [P2] Backend and site URLs are hard-coded; no environment configuration; placeholder domain in metadata, sitemap and robots
- BUG-042 [P4] Content freshness relies on time only (1h revalidate, 24h stale-while-revalidate); no on-demand invalidation
- BUG-043 [P4] Every page loads 10 webfont files (5 weights x 2 subsets) and ~18 route prefetches
- BUG-044 [P4] Cart/wishlist do not sync between open tabs
- BUG-045 [P3] Image lightbox dialog is taller than a landscape phone viewport (top -4px, bottom 380px of 375px)
- BUG-046 [P2] Hard-coded flash-sale end (2026-12-31) and coupon expiry: sale stays displayed as live at 00:00:00 after it ends; all demo coupons die the same day
- BUG-047 [P3] JSON-LD injected with plain JSON.stringify (no '<' escaping) from API-sourced strings
- BUG-048 [P3] No security response headers (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy); X-Powered-By exposed
- BUG-049 [P4] Search pages share one static title regardless of query
- BUG-050 [P3] 13 routes reuse the site-wide default meta description (home, login, register, forgot-password, account/*, checkout/success)
- BUG-051 [P3] No canonical URLs and no noindex on private/duplicate pages (cart, checkout, account, wishlist, login, ?sort/?page variants)
- BUG-052 [P3] Open Graph/Twitter tags only on product pages; home, categories and content pages have none
- BUG-053 [P4] Product-card images have empty alt text
- BUG-054 [P3] Customer PII (phone, address, order history) stays in localStorage after logout
- BUG-055 [P2] Storefront catalogue is a public demo feed with prices derived from a placeholder USD→BDT rate of 120
- BUG-056 [P2] Fabricated testimonials and unverified business claims shown as fact
- BUG-057 [P2] Privacy policy, terms and return policy are generated copy that needs legal review
- BUG-058 [P4] Dead code and redundant dependencies
- BUG-059 [P3] LCP image is lazy-loaded and not prioritised (mobile LCP 3.4s home, 3.2s category, 2.56s product vs 2.5s target)
- BUG-060 [P3] Colour-contrast failures: 11px white text on orange promo badges, .eyebrow promo-400 labels, strikethrough old prices
- BUG-061 [P4] Heading order: product-card titles are <h3> directly under <h1> on listing pages
- BUG-062 [P4] ~52-57 KB unused JavaScript and legacy-JS polyfills; single render-blocking stylesheet
- BUG-063 [P3] Image lightbox does not contain focus (Tab leaves the dialog; page behind not inert; aria-modal absent)
- BUG-064 [P3] Layout overflows horizontally and clips text when the root font size is 200% (WCAG 1.4.4 proxy)
- BUG-065 [P3] Form control borders have ~1.2:1 contrast against the page (WCAG 1.4.11 needs 3:1)
- BUG-013 [P3] Small touch/click targets: footer and breadcrumb links 19-23px tall, carousel dots 20px wide
- BUG-066 [P3] An order placed as a guest is not linked to the account after the customer logs in
- BUG-067 [P4] No component/E2E/accessibility tests, no CI configuration, no stable test selectors (data-testid)
- BUG-068 [P3] No error monitoring, analytics, rollback procedure or deployment documentation; README is the create-next-app template
- BUG-003 [P2] First request to an unknown product/category slug returns HTTP 200 (soft-404); only later requests return 404
- BUG-006 [P3] Dev-mode error: params/searchParams accessed outside <Suspense> on /category/[slug] and /product/[slug]
- BUG-007 [P3] Account pages and the order-success page have no <h1>

## How to resume
`cd qa-reports/tests`; start the app with `cd ../.. && npm run build && npx next start -p 3100`; results are in `qa-reports/logs/results.json`; phase scripts are `qa-reports/tests/phaseNN.cjs`.
