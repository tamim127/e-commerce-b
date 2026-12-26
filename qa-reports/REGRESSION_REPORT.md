# REGRESSION REPORT

Generated 2026-12-21T12:54:56.151Z.

Audit mode was used: **no application source, configuration or dependency was modified during QA**, so there is no fix to reproduce-before/retest-after. Regression work therefore consisted of comparing the final state with the first baseline and re-running the automated gates.

| Check | Result |
|---|---|
| Source/config/package files modified after the QA production build | none (`find -newer`) |
| `npx tsc --noEmit` | exit 0 |
| `npx eslint --ignore-pattern "qa-reports/**"` | exit 0 |
| `npx vitest run` | 6 files, 59 tests passed |
| Full route crawl (35 routes × 3 viewports = 105 loads) vs the first crawl | **0 differences** in status, title, h1, overflow, console, page errors, bad/failed requests, link counts |
| Purchase journey (desktop + mobile) executed last | same results |
| Production build | not re-run (would overwrite the .next output being served); unchanged inputs |

Original failures stay recorded as FAIL in TEST_RESULTS.md and BUG_REPORT.md (retest status PENDING). One regression introduced by earlier (pre-QA) work in this session was found: **BUG-002** (mobile tab bar covers the footer copyright).

## REG item results
- REG-001-NO-FIXES: N/A — Audit mode: no source changes were authorised, so no fix exists to reproduce-before/retest-after. All failures remain open and are listed in BUG_REPOR
- REG-002-NO-FIXES: N/A — Audit mode: no source changes were authorised, so no fix exists to reproduce-before/retest-after. All failures remain open and are listed in BUG_REPOR
- REG-003-NO-FIXES: N/A — Audit mode: no source changes were authorised, so no fix exists to reproduce-before/retest-after. All failures remain open and are listed in BUG_REPOR
- REG-004-NO-FIXES: N/A — Audit mode: no source changes were authorised, so no fix exists to reproduce-before/retest-after. All failures remain open and are listed in BUG_REPOR
- REG-005-MOBILE: PASS — 105 loads compared across the run: 0 differences in status, title, h1, overflow, console, page errors, bad/failed requests, link counts
- REG-006-TABLET: PASS — 0 differences
- REG-007-DESKTOP: PASS — 0 differences
- REG-008-LANG: N/A — Single language (bn)
- REG-009-JOURNEYS: PASS — Purchase journey re-executed on desktop and mobile after all other phases (journey.cjs); results as recorded in Phase 22
- REG-010-NO-CHANGE: N/A — No code changed after the first full run, so earlier API/error-state/authentication/accessibility results stand; nothing to retest
- REG-011-NO-CHANGE: N/A — No code changed after the first full run, so earlier API/error-state/authentication/accessibility results stand; nothing to retest
- REG-012-NO-CHANGE: N/A — No code changed after the first full run, so earlier API/error-state/authentication/accessibility results stand; nothing to retest
- REG-013-NO-CHANGE: N/A — No code changed after the first full run, so earlier API/error-state/authentication/accessibility results stand; nothing to retest
- REG-014-CONSOLE: PASS — 0 new console errors/page errors (only the intentional 404 lines)
- REG-015-NETWORK: PASS — 0 failed requests; only intentional 404s
- REG-016-LINT: PASS — exit 0
- REG-017-TSC: PASS — exit 0
- REG-018-TESTS: PASS — 6 files, 59 tests passed
- REG-019-BUILD: NOT_TESTED — Not re-run: it would overwrite .next while the QA server is serving it. No source/config/package file changed since the QA build (find -newer returned
- REG-020-GIT-DIFF: PASS — git status: the 14 modified and 3 untracked application files existed before QA started (earlier mobile/footer/mega-menu work); QA added only qa-repor

Git state: the 14 modified and 3 untracked application files predate QA (mobile tab bar, footer, mega menu work); QA added only `qa-reports/`. Nothing is committed.
