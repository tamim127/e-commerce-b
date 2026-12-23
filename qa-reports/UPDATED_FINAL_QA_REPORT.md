# UPDATED FINAL QA REPORT

Supersedes the release call in FINAL_QA_REPORT.md (original decision: **NO-GO**, 67 bugs, 367 failed tests). Date: 2026-12-22.

## Bug status

- Original: 67 bugs (P0 0, P1 1, P2 11, P3 34, P4 21).
- Now: 48 fixed and verified, 4 backend-dependent, 4 client-content, 1 external-dependency, 2 needing approval, 2 unverified, 6 still open, 0 blocked.
- Open P1: BUG-009. Open or not-fixed P2: BUG-010 (CLIENT_CONTENT_REQUIRED), BUG-036 (STILL_OPEN), BUG-037 (UNVERIFIED), BUG-055 (CLIENT_CONTENT_REQUIRED), BUG-056 (CLIENT_CONTENT_REQUIRED), BUG-057 (CLIENT_CONTENT_REQUIRED).

| ID | Pri | Classification | Title |
|---|---|---|---|
| BUG-001 | P3 | NEEDS_APPROVAL | eslint 10 violates peer ranges of eslint-config-next's plugins (npm ls exit 1) |
| BUG-009 | P1 | BACKEND_DEPENDENT | All server-facing flows are simulated: login/register accept anything, contact/newsletter/forgot-password/checkout only fake success |
| BUG-010 | P2 | CLIENT_CONTENT_REQUIRED | Placeholder business details are displayed to users |
| BUG-018 | P3 | UNVERIFIED | Browser Back does not restore scroll position |
| BUG-033 | P3 | BACKEND_DEPENDENT | No spam/abuse protection on public forms |
| BUG-036 | P2 | STILL_OPEN | API failure/empty feed silently replaced by bundled sample catalogue; no circuit breaker (each uncached request waits up to 8s) |
| BUG-037 | P2 | UNVERIFIED | (Unverified, intermittent) /category/fashion returned HTTP 404 on freshly started production servers for ~25 minutes, then stopped |
| BUG-039 | P4 | NEEDS_APPROVAL | No offline support or message |
| BUG-042 | P4 | BACKEND_DEPENDENT | Content freshness relies on time only (1h revalidate, 24h stale-while-revalidate); no on-demand invalidation |
| BUG-043 | P4 | STILL_OPEN | Every page loads 10 webfont files (5 weights x 2 subsets) and ~18 route prefetches |
| BUG-055 | P2 | CLIENT_CONTENT_REQUIRED | Storefront catalogue is a public demo feed with prices derived from a placeholder USD→BDT rate of 120 |
| BUG-056 | P2 | CLIENT_CONTENT_REQUIRED | Fabricated testimonials and unverified business claims shown as fact |
| BUG-057 | P2 | CLIENT_CONTENT_REQUIRED | Privacy policy, terms and return policy are generated copy that needs legal review |
| BUG-059 | P3 | STILL_OPEN | LCP image is lazy-loaded and not prioritised (mobile LCP 3.4s home, 3.2s category, 2.56s product vs 2.5s target) |
| BUG-062 | P4 | STILL_OPEN | ~52-57 KB unused JavaScript and legacy-JS polyfills; single render-blocking stylesheet |
| BUG-064 | P3 | STILL_OPEN | Layout overflows horizontally and clips text when the root font size is 200% (WCAG 1.4.4 proxy) |
| BUG-066 | P3 | BACKEND_DEPENDENT | An order placed as a guest is not linked to the account after the customer logs in |
| BUG-067 | P4 | STILL_OPEN | No component/E2E/accessibility tests, no CI configuration, no stable test selectors (data-testid) |
| BUG-068 | P3 | EXTERNAL_DEPENDENCY | No error monitoring, analytics, rollback procedure or deployment documentation; README is the create-next-app template |

## Release decisions

- **A. Frontend ready for backend integration:** YES, with conditions (FRONTEND_READINESS_REPORT.md).
- **B. Ready for public production use:** NO (BUG-009 and missing business content).

## Gates

tsc clean; eslint 0/0; vitest 74/74; demo and production builds exit 0; axe 0 violations (39 scans); crawl 105 loads without error; responsive sweep 0 flagged cells; CSP 0 violations (8 pages); Lighthouse a11y/BP/SEO 100 on all six pages, desktop performance 99-100.

## What is still unmeasured

The original 2,780-instance matrix was not re-run in full; the checks listed above and in RETEST_REPORT.md were. Mobile home/category LCP remains above target.

Supporting documents: FIX_REPORT.md, RETEST_REPORT.md, BEFORE_AFTER_REPORT.md, BACKEND_REQUIREMENTS.md, CLIENT_CONTENT_REQUIRED.md, FRONTEND_READINESS_REPORT.md.
