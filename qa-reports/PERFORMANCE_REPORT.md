# PERFORMANCE REPORT

Generated 2026-12-21T12:54:56.147Z.

## Test conditions and limits
- Lab measurements only. **No field data / CrUX exists**, so nothing here is a 75th-percentile real-user figure.
- Production build served by `next start` on localhost (loopback network, ~7-12 ms TTFB is NOT representative of a CDN/real network).
- Lighthouse 13.9.1, Chrome 159 headless. Mobile = Lighthouse mobile preset (simulated slow-4G, 4x CPU). Desktop = custom (RTT 40 ms, 10 Mbps, no CPU slowdown). 3 runs per combination; median reported.
- INP was **not measured** (needs real interaction/field data); Total Blocking Time is shown as a proxy.

## Lighthouse (median of 3)
| Page | Form factor | Perf | A11y | Best practices | SEO | FCP | LCP | CLS | TBT | Speed Index | Transfer |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| HOME | mobile | 89 | 97 | 100 | 100 | 1.09 s | 3.39 s | 0 | 190 ms | 1.58 s | 1174 KB |
| CATEGORY | mobile | 91 | 95 | 100 | 100 | 1.06 s | 3.18 s | 0 | 183 ms | 1.09 s | 940 KB |
| PRODUCT | mobile | 95 | 97 | 100 | 100 | 1.06 s | 2.56 s | 0 | 122 ms | 1.06 s | 735 KB |
| HOME | desktop | 100 | 97 | 100 | 100 | 0.30 s | 0.68 s | 0 | 0 ms | 0.56 s | 1186 KB |
| CATEGORY | desktop | 100 | 95 | 100 | 100 | 0.29 s | 0.80 s | 0 | 0 ms | 0.38 s | 952 KB |
| PRODUCT | desktop | 100 | 97 | 100 | 100 | 0.29 s | 0.53 s | 0 | 0 ms | 0.36 s | 832 KB |

Targets: Performance 90+, Accessibility 95+, Best Practices 95+, SEO 95+, LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms (not measured).
**Misses:** mobile Home performance 89; mobile LCP 3.39 s (Home), 3.18 s (Category), 2.56 s (Product). Lighthouse SEO 100 does not check canonical/OG (see SEO phase).

## Other measurements
| Measure | Result |
|---|---|
| Static JS | 37 chunks, 1,173 KB raw / 378 KB gzip (whole app); largest chunk 224 KB raw |
| CSS | 1 file, 91 KB raw / 16 KB gzip |
| Fonts | 10 woff2 files (5 weights × bengali/latin), 245 KB total |
| Requests (Home) | 79 (10 fonts, 22 scripts, 18 prefetches, 26 images) |
| DOM nodes | Home 2629, Category 1082, Product 914 |
| Warm vs cold load (localhost) | Home 252 → 121 ms |
| Client route transitions | 198, 491, 527, 411 ms; category→product 161 ms |
| Heap after 30 navigations | 7.8 → 5.8 → 7.5 MB (no growth) |
| Scroll / carousel frames | avg 16.7 ms, 0 janky; carousel worst 34 ms |
| Slow-4G + 4x CPU (CDP, 375px) | FCP 4.4 s, LCP 7.2 s, CLS 0.157, load 14.4 s |
| Compression | gzip on HTML/JS |
| Caching | pages s-maxage=3600 + SWR 1d; static assets immutable 1y |
| Third-party scripts | none |

## Bottlenecks
1. **LCP image not prioritised** (BUG-059): lazy-loaded above-the-fold images, no fetchpriority=high (Lighthouse lcp-discovery-insight).
2. CLS 0.157 under Slow-4G throttling (BUG-041), 0.00 on normal networks.
3. ~52-57 KB unused JS, legacy-JS polyfills, one render-blocking stylesheet (BUG-062).
4. 10 font files and ~18 route prefetches per page (BUG-043).
5. Slowest API behaviour is outage-time: each uncached request waits up to 8 s (BUG-036).

## Result counts
{"PASS":76,"FAIL":16,"BLOCKED":0,"NOT_TESTED":1,"N/A":0}
