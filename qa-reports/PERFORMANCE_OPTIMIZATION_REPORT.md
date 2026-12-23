# PERFORMANCE OPTIMIZATION REPORT

Production build, local `next start`, Lighthouse 13 (headless Chrome 159), simulated throttling: mobile = Moto-class 412x823 @1.75, slow 4G (RTT 150 ms, 1.6 Mbps), 4x CPU; desktop = 1350x940, 10 Mbps, no CPU throttle. Five runs per page and form factor; values are **median [min–max]**. Original = first audit (median of 3); previous fix = fix-mode final (median of 3). Raw runs: `final-regression/logs/perf-final-*.json`.

## Final result

### Mobile
| Page | Perf: original | Perf: previous fix | Perf: final | A11y | Best practices | SEO | LCP s | FCP s | TBT ms | CLS |
|---|---|---|---|---|---|---|---|---|---|---|
| HOME | 89 | 83 | 90 [81–93] | 100 [100–100] | 100 [100–100] | 100 [100–100] | 3.56 [3.09–3.61] | 1.06 [1.06–1.06] | 85 [46–384] | 0.000 [0.000–0.000] |
| CATEGORY | 91 | 88 | 91 [75–92] | 100 [100–100] | 100 [100–100] | 100 [100–100] | 3.35 [3.21–3.48] | 1.06 [1.06–1.08] | 89 [29–724] | 0.000 [0.000–0.000] |
| PRODUCT | 95 | 98 | 98 [87–99] | 100 [100–100] | 100 [100–100] | 100 [100–100] | 2.34 [2.26–3.35] | 1.06 [1.06–1.07] | 84 [24–256] | 0.000 [0.000–0.000] |

### Desktop
| Page | Perf: original | Perf: previous fix | Perf: final | A11y | Best practices | SEO | LCP s | FCP s | TBT ms | CLS |
|---|---|---|---|---|---|---|---|---|---|---|
| HOME | 100 | 100 | 100 [100–100] | 100 [100–100] | 100 [100–100] | 100 [100–100] | 0.60 [0.60–0.81] | 0.30 [0.29–0.31] | 0 [0–18] | 0.000 [0.000–0.003] |
| CATEGORY | 100 | 99 | 100 [100–100] | 100 [100–100] | 100 [100–100] | 100 [100–100] | 0.73 [0.64–0.74] | 0.29 [0.29–0.34] | 0 [0–0] | 0.000 [0.000–0.003] |
| PRODUCT | 100 | 100 | 100 [100–100] | 100 [100–100] | 100 [100–100] | 100 [100–100] | 0.50 [0.50–0.72] | 0.29 [0.29–0.31] | 0 [0–0] | 0.000 [0.000–0.003] |

Targets: mobile >= 90, desktop >= 95, A11y/BP/SEO >= 95, LCP <= 2.5 s, CLS <= 0.1, INP <= 200 ms.

- **Met:** performance score on all six page/form-factor pairs; accessibility, best practices, SEO and CLS everywhere; LCP on desktop and on the mobile product page.
- **Not met:** simulated mobile LCP on **home (3.56 s)** and **category (3.35 s)**. Ownership and the measured bottleneck are below. Nothing was manipulated: same throttling, same machine, no cache warming between runs, no flags changed between baseline and final.
- **INP** cannot be measured in the lab. Total Blocking Time is the proxy: mobile home 85 ms, category 89 ms, product 84 ms.

## Resource profile (median)

| Page (mobile) | JS KB (transfer) | Images KB | Fonts KB | CSS KB | Total KB | Requests | Long tasks | Unused JS KB |
|---|---|---|---|---|---|---|---|---|
| HOME | 206 | 463 | 189 | 16 | 949 | 68 | 4 | 27 |
| CATEGORY | 206 | 198 | 189 | 16 | 686 | 45 | 4 | 28 |
| PRODUCT | 215 | 91 | 189 | 16 | 597 | 40 | 4 | 28 |

Before this phase (5-run baseline on the previous build): home JS 353 KB / total 1,186 KB / 80 requests; category JS 362 KB / 946 KB / 62 requests.

## Diagnosis (evidence, not guesses)

1. **What LCP is.** Home: the first hero slide image. Category: the first product card image. Both are discoverable in the initial HTML, `fetchpriority=high`, not lazy (verified by Lighthouse's discovery insight).
2. **Where the time goes (observed, local):** TTFB ~12 ms, resource load delay ~30–70 ms, resource load duration ~10–20 ms, **element render delay ~230–380 ms**. The image itself is not slow; the paint waits.
3. **Why Lighthouse reports 3+ seconds anyway.** Real Chrome with CDP slow-4G + 4x CPU gives LCP 2.9 s (home) and 1.6–1.9 s (category) (`reeval.json`, `lcpdetail.cjs`). Lighthouse's lantern model re-simulates the whole dependency graph at 1.6 Mbps and counts every request that started before the observed LCP time. On this page that is HTML+RSC (54 KB gz), CSS (16 KB), all eight font files (190 KB), the React/Next runtime (~117 KB gz) and the images in the first viewport: roughly 600 KB, i.e. about 3 s at 200 KB/s. The category result is **bimodal** for the same reason: when the observed LCP lands before the second wave of card images starts (about 1 run in 5) the simulation gives 1.6–1.8 s, otherwise ~3.3 s.
4. **CPU is not the limit:** TBT 37–90 ms; the long tasks are React hydration (the React runtime chunk accounts for ~640 ms of scripting at 4x).

## What was changed, in order, with the measurement of each step (mobile, 5 runs)

| Step | Home perf / LCP | Category perf / LCP | Decision |
|---|---|---|---|
| Baseline | 83 / 4.29 s | 88 / 3.92 s | - |
| Mount non-first hero slide images only after load (stacked slides were fetching all images at once); remove eager+high priority from below-the-fold flash-sale cards | 89 / 3.55 s | 88 / 3.16 s | kept |
| No viewport prefetch on utility links (header, footer, tab bar) | 81 / 3.49 s (noisy) | 91 / 3.45 s | kept (-120 KB JS transferred) |
| Lazy-load menu drawer, filter drawer, toaster, newsletter form (zod), product lightbox | 91 / 3.57 s | 92 / 3.33 s | kept |
| font-display: swap instead of optional | 93 / 3.10 s | 92 / 3.32 s | rejected: reintroduces layout shift when fonts arrive late |
| Fonts without preload | 95 / 2.71 s | 93 / 3.19 s | REJECTED: the brand font was never applied on first view (0/6 loads); the gain came from deleting the design |
| Remove (shop)/loading.tsx | 85 / 3.70 s | 92 / 3.28 s | rejected: no gain |
| Skeleton at least one viewport tall; font-display optional (CLS) | - | - | kept: removes the intermittent CLS 0.84 and the 0.14 slow-4G shift |

Also verified and kept: preloaded `optional` fonts are applied on first view at unthrottled, 10 Mbps and 1.6 Mbps (6/6 loads each).

## Zod, icons, animation, JavaScript

- **The "~55 KB increase" investigated:** it was the zod chunk (389 KB raw, ~90 KB gz) being pulled into the home page by the newsletter form and into every route that prefetched /cart or /login. Now the newsletter form mounts when it nears the viewport (dynamic import), zod is jitless (`z.config({ jitless: true })`, required by the CSP) and utility links no longer prefetch. Validation behaviour is unchanged (95 tests).
- Icons: lucide imports are per-icon (tree-shaken). No animation library is installed; animations are CSS only.
- Remaining JS on a category page: React/Next runtime ~117 KB gz + application code ~70 KB gz; the only third-party libraries on the first load are zustand and base-ui's small primitives.

## Images

next/image with WebP, responsive `sizes`, priority only for the first row, `loading=eager` for the first 8 listing cards without raising priority, lazy below. Visible quality unchanged (default quality 75). AVIF is not enabled: it would increase CPU time on slow phones and the optimizer on the host decides.

## Remaining bottlenecks and ownership

| Bottleneck | Owner | What it would take |
|---|---|---|
| ~190 KB of fonts (four Hind Siliguri weights, bengali + latin) counted before LCP in the simulation | design/owner | variable font or fewer weights: changes the look (needs approval) |
| React/Next runtime ~117 KB gz and ~640 ms scripting at 4x | framework | none available |
| HTML + RSC payload ~54 KB gz (cards are serialized twice: markup and flight data) | frontend architecture | server-render fewer cards on first paint (e.g. 12 instead of 35 on home) or convert cards to a leaner client boundary: a product/design trade-off |
| Real-network behaviour | hosting | CDN, HTTP/2+3, Brotli, image CDN will change the real numbers; re-measure on the deployed site |

Not measured: field data (CrUX), INP from real interactions, real devices.
