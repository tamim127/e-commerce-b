# Agent 07 status (Frontend stabilization and performance)

## Method
- A/B builds are made from a frozen snapshot of the tree (scratch dir, node_modules junction, `turbopack.root: "C:/"` in the snapshot's config copy only) so other agents' concurrent edits cannot confound before/after. Server on :3207 only. Snapshot-only stub: `src/components/reviews/review-form.tsx` (A08 file was missing; demo renders null).
- Lighthouse: `qa-reports/tests/lh5.mjs`, 5 runs per page, A/B interleaved (A,B,A,B), CPU load sampled every 10 s.

## Done
- Baseline (project build, 09:10, CPU avg 65%): mobile HOME 85 [83-92] LCP 3.61 s, CATEGORY 91 [89-92] LCP 3.36 s, PRODUCT 93 [89-98] LCP 2.36 s. Reproduces the QA numbers.
- Root cause found for the LCP "element render delay": React streaming outlines every completed Suspense boundary once >12.8 KB has been flushed and reveals it no earlier than 300 ms after the shell's first frame (`$RT+300` in `$RC`). The hero is inside two boundaries ((shop)/loading.tsx and its own Suspense), so it paints >= 300 ms after FCP, and lazy images revealed with it start before the observed LCP, which Lighthouse's simulation then counts.
- RatingStars: 30 DOM nodes per rating -> 1 masked element (`.rating-stars` in globals.css). Home HTML 985 KB -> 570 KB raw, 54.3 -> 46.9 KB gz, elements 2,773 -> 1,627; category 48.0 -> 44.7 KB gz, 1,160 -> 800 elements. Pixel diff (102 element shots at DPR 1/1.75/3): <= 25 px per rating differ by > 48 levels, all on the partial-star boundary column (sub-pixel), noise floor maxd 4.
- Root not-found (full header + footer) is serialised twice into every page's RSC payload (Next sends not-found UI with every route).

## In progress
- Lighthouse A/B for RatingStars (running).

## Next
1. Variant D: remove Suspense around HeroSection + (shop)/loading.tsx, check build/route table, A/B.
2. Variant C: `(shop)/not-found.tsx` + `components/shared/not-found-content.tsx` (bytes only).
3. BUG-043 font weights proof: `qa-reports/tests/a07-fontweights.cjs`.
4. Re-verify scripts (responsive, nav, scroll, a11y) on final snapshot build.
5. Copy final changes into project, vitest/tsc/eslint, write engineering/PERFORMANCE_REPORT.md.

## Notes for TL
- BUG-001 unchanged upstream (2026-12-23): eslint-plugin-react 7.37.5 / import 2.32.0 / jsx-a11y 6.10.2 peer ranges still end at ESLint 9. next 16.5.3 and eslint-config-next 16.5.3 are available (installed 16.5.1) - TL decision.
- Font subsetting tooling (fonttools/pyftsubset or a node subsetter) is not installed; no Python on the machine.

## Blockers
- none
