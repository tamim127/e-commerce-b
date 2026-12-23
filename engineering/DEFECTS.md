# Full-stack defects (Agent 09, independent verifier)

Statuses: OPEN (found, not fixed) -> FIXED (owner says fixed) -> VERIFIED (A09 re-tested, evidence attached) / REOPENED.
Severity: Critical (data loss, security breach, payment/order corruption, site down), High (core journey broken),
Medium (feature wrong, workaround exists), Low (cosmetic, minor a11y/UX).
Evidence paths are relative to the repo root. The TL routes OPEN items to the owner agent.

| ID | Severity | Owner | Title | Status |
|---|---|---|---|---|
| FS-001 | Low | A07 | Header cart link fails axe `label-content-name-mismatch` (WCAG 2.5.3) when the cart has items | OPEN |
| FS-002 | Medium | A03 (A01 helper) | Full backend e2e run (`npm run test:e2e`) fails: users.e2e-spec depends on reference roles that earlier suites truncate | OPEN |

## FS-001 Header cart link: accessible name does not contain the visible text (WCAG 2.5.3)

- Severity: Low (axe impact "serious"; WCAG 2.1 A 2.5.3 Label in Name). Owner: A07 (`src/components/layout/header-actions.tsx`).
- Found: 2026-12-23, `e2e/a11y/axe.spec.ts` "A11Y checkout with a cart and cart with items", chromium-desktop, demo-mode production build (.next-a09).
- Reproduction: open any product, add it to the cart, open `/cart`, run axe 4.14.1 with tags wcag2a/wcag2aa/wcag21a/wcag21aa.
- Expected: 0 critical/serious violations.
- Actual: `label-content-name-mismatch` on `a[data-testid="cart-link"]`. The link has `aria-label="কার্ট, ১টি পণ্য"` while its visible content is the text "কার্ট" plus the count badge; axe reports the visible label is not part of the accessible name once the badge is present. Not yet checked whether the earlier frontend audit (0 axe violations) scanned with an empty cart; the same scan on `/cart` with an empty cart passes in this suite. Suggested fix: let the accessible name start with exactly the visible text and keep the count in the name, e.g. `aria-label` removed and a visually-hidden `<span>` with ", ১টি পণ্য" added, or check the same for the wishlist link.
- Evidence: `qa-reports/fullstack/evidence/FS-001/` (screenshot, Playwright trace, error-context.md; copied from run 2026-12-23T03-12-30).

## FS-002 Backend e2e suites are order-dependent: `npm run test:e2e` is red

- Severity: Medium (CI gate for the whole backend e2e suite fails; each suite passes alone). Owner: A03 (`backend/test/users.e2e-spec.ts`), helper option for A01 (`backend/test/helpers`).
- Found: 2026-12-23 09:40, A09 run on a fresh UTF8 DB `kb_test_backend` (migrate deploy + reference seed).
- Reproduction: `cd backend && DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_test_backend npx jest -c test/jest-e2e.config.cjs --runInBand --testPathIgnorePatterns test/qa`.
- Expected: all suites pass in one run (CI runs them together).
- Actual: 5 suites, 86 tests: 81 pass, 5 fail, all in `users.e2e-spec.ts` ("Role 'admin' not found. Run the reference seed first", `role.findUniqueOrThrow` not found). `foundation.e2e-spec.ts` and `a06-admin.e2e-spec.ts` call `truncateAll(t.prisma)` without keeping `roles/permissions/role_permissions`; `users.e2e-spec.ts` keeps them but never re-creates them. `users.e2e-spec.ts` alone: 7/7 pass.
- Suggested fix: suites that need reference data re-seed it in `beforeAll` (e.g. a shared `seedReference(prisma)` helper running `prisma/seed.ts` logic), instead of relying on what earlier suites left.
- Evidence: `qa-reports/fullstack/evidence/FS-002-backend-e2e-full-run.log`.
