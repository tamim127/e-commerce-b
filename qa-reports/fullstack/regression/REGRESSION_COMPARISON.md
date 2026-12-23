# Regression comparison (full-stack phase)

Generated 2026-12-23T03:28:53.985Z by `qa-reports/fullstack/regression/tests/compare-results.cjs`.
Baseline: `qa-reports/final-regression/logs/results.json` (frozen, not modified). Current: `qa-reports/fullstack/regression/logs/results.json`
(demo-mode production build `.next-a09` on :3209, harness copied to `qa-reports/fullstack/regression/tests`).

## Totals by original instance id

| Status | Baseline | Current |
|---|---|---|
| PASS | 2390 | 0 |
| FAIL | 80 | 0 |
| BLOCKED | 122 | 0 |
| NOT_TESTED | 16 | 0 |
| N/A | 173 | 0 |
| NOT_EXECUTED (in baseline, not re-run) | - | 2781 |
| Total | 2781 | 0 |

Transitions: PASS -> NOT_EXECUTED: 2390; N/A -> NOT_EXECUTED: 173; BLOCKED -> NOT_EXECUTED: 122; FAIL -> NOT_EXECUTED: 80; NOT_TESTED -> NOT_EXECUTED: 16.

## PASS -> FAIL regressions (0)

None.

## Other status changes (0)

| id | phase | from | to | actual |
|---|---|---|---|---|

## Not executed in this run (2781)

Steps deliberately excluded, with reasons: `build-003` (npm ci --dry-run touches the shared install (rule 5)); `devcheck` (targets the user's next dev on :3000 (not ours)); `dev-net` (targets the user's next dev on :3000 (not ours)); `lighthouse` (writes into baseline qa-reports/logs; performance owned by A07); `fixtures` (writes into baseline qa-reports/logs; ~25 extra builds); `fixtures2` (same as fixtures); `coldstart3` (writes into baseline qa-reports/logs).
Instances whose producing step did not run are listed in `logs/comparison.json` (`changed[].to == "NOT_EXECUTED"`).

## New full-stack instances (104)

Counts: PASS 42, FAIL 4, NOT_TESTED 58. Ids: `FS-E2E-<test id>-<project>` (Playwright), `FS-API-<test id>` (Jest). Full list in `logs/comparison.json`.

### Failing new instances

| id | title | error |
|---|---|---|
| FS-E2E-A11Y-chromium-desktop | A11Y checkout with a cart and cart with items | Error: /cart (items): [  {   "id": "label-content-name-mismatch",   "impact": "serious",   "help": "Elements must have their visible text as part of their accessible name",   "nodes": [    "a[data-tes |
| FS-E2E-J-CAT-04-chromium-desktop | J-CAT-04 search from the header shows matching API results | Error: expect(locator).toBeVisible() failed  Locator: locator('main:visible').first().getByTestId('product-card').first() Expected: visible Timeout: 10000ms Error: element(s) not found  Call log:   -  |
| FS-E2E-J-CAT-04-chromium-mobile | J-CAT-04 search from the header shows matching API results | TimeoutError: locator.fill: Timeout 15000ms exceeded. Call log:   - waiting for getByTestId('search-input').first()     - locator resolved to <input value="" type="search" role="combobox" autocomplete |
| FS-E2E-RESP-01-chromium-desktop | RESP-01 width sweep: no horizontal overflow on key pages | Test timeout of 240000ms exceeded. |
