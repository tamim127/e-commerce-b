# BEFORE / AFTER

## Lighthouse (median of 3 runs; production build; mobile = simulated slow 4G + 4x CPU, desktop = 10 Mbps / no CPU throttle)

| Page / form factor | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |
|---|---|---|---|---|---|---|---|
| mobile-HOME | 89 -> 83 | 97 -> 100 | 100 -> 100 | 100 -> 100 | 3.39 -> 4.60 s | 0 -> 0 | 190 -> 121 ms |
| mobile-CATEGORY | 91 -> 88 | 95 -> 100 | 100 -> 100 | 100 -> 100 | 3.18 -> 3.92 s | 0 -> 0 | 183 -> 117 ms |
| mobile-PRODUCT | 95 -> 98 | 97 -> 100 | 100 -> 100 | 100 -> 100 | 2.56 -> 2.34 s | 0 -> 0 | 122 -> 59 ms |
| desktop-HOME | 100 -> 100 | 97 -> 100 | 100 -> 100 | 100 -> 100 | 0.68 -> 0.60 s | 0 -> 0 | 0 -> 0 ms |
| desktop-CATEGORY | 100 -> 99 | 95 -> 100 | 100 -> 100 | 100 -> 100 | 0.80 -> 0.89 s | 0 -> 0 | 0 -> 0 ms |
| desktop-PRODUCT | 100 -> 100 | 97 -> 100 | 100 -> 100 | 100 -> 100 | 0.53 -> 0.50 s | 0 -> 0 | 0 -> 0 ms |

Targets from the brief: mobile 90+, desktop 95+, A11y/BP/SEO 95+, LCP <= 2.5s, CLS <= 0.1.

- **Met:** accessibility, best practices, SEO and CLS on all six; desktop performance and LCP on all three; mobile product page (98, 2.34s).
- **Not met:** mobile home and mobile category performance (83 and 88) and LCP (4.6s and 3.9s). These two numbers did not improve. Run-to-run spread on this machine is large for the same build (home mobile runs 73/83/93 in the final session; the five measurement sessions I took ranged 82-93 for home and 88-99 for category), so I do not claim a regression or an improvement; I claim the target is not reliably met. The remaining cost is image weight and hydration on a slow-4G profile, not a missing priority hint.

## Crawl (105 loads)

| Metric | Before | After |
|---|---|---|
| Loads | 105 | 105 |
| HTTP 200 / 404 | 96 / 9 | 96 / 9 |
| Loads without exactly one h1 | 18 | 0 |
| Loads without canonical | 105 | 0 |
| Loads without og:title | 90 | 0 |
| Horizontal overflow | 0 | 0 |
| Broken images | 0 | 0 |
| Images without alt attribute | 0 | 0 |

## Accessibility (axe, 39 scans)

Before: color-contrast, heading-order and other violations on most pages (ACCESSIBILITY_REPORT.md). After: 0 violations.

## Screenshots

Before-fix screenshots of the crawled routes were overwritten when the crawl was re-run into the same folder, so a true visual before/after pair exists only where noted. Available after-fix captures (in `screenshots/`): `after-footer-bottom-375.png`, `after-hero-320x568.png`, and the full set of 375/1440 route captures from the latest crawl (`375x812-*.png`, `1440x900-*.png`). The original behaviour is documented by the measured values in BUG_REPORT.md (for example footer copyright covered by the tab bar, 352px lightbox, 79px text in a 47px field), not by retained images. `resp-lightbox-375.png` and `resp-lightbox-1440.png` are from the original audit.
