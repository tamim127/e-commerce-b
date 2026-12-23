# REMAINING WORK INVENTORY (Phase 01)

## Register reconciliation

- The register has **67 entries, numbered BUG-001 to BUG-068 with BUG-014 absent**. That is why the highest ID (68) is larger than the count (67).
- BUG-014 has no entry in `logs/results.json`, no instance referencing it, no mention in any report or script, and none in the session transcript. The only explanation consistent with the evidence is that the number was allocated during the audit and never registered; there is no record of a withdrawn, merged or reclassified bug. No duplicates exist (67 unique IDs, 67 detail sections). Nothing is renumbered, to keep every cross-reference stable.
- Reclassifications since the baseline: none of the IDs changed number; their status moved per FIX_REPORT.md.

## Baseline test matrix (unchanged)

2,780 instances over 787 checklist items: PASS 2,081, FAIL 367, BLOCKED 127, NOT_TESTED 32, N/A 173. Phase scripts `phase*.cjs` are assertion/assembly scripts that read measurements written by collector scripts into `logs/*.json`; a handful of statuses and the build/curl logs were produced by hand-run commands.

## Work still to do (from the user's brief and FIX_REPORT.md)

| Item | Status going in |
|---|---|
| BUG-036, 043, 059, 062, 064, 067 (open frontend bugs) | STILL_OPEN |
| BUG-018, 037 | UNVERIFIED |
| BUG-001, 039 | NEEDS_APPROVAL (find non-downgrade/non-service-worker route) |
| BUG-068 | EXTERNAL_DEPENDENCY (resolve the frontend-controlled part) |
| Mobile LCP home 4.6s / category 3.9s | open |
| Architecture / maintainability review | not done |
| API contract document | not done |
| Full original matrix rerun into `final-regression/` | not done (only a targeted subset was run before) |
| Final reports (7 files) | not done |

Backend-dependent (stay open, not frontend work): BUG-009, 033, 042, 066. Client-content: BUG-005, 010, 055, 056, 057.

Nothing previously "fixed" is assumed to still pass; the full rerun in Phase 08 re-checks it.
