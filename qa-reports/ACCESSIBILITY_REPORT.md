# ACCESSIBILITY REPORT

Generated 2026-12-21T12:54:56.148Z. Target standard: WCAG 2.2 AA. **Automated testing alone cannot establish compliance**, and no screen reader was available (A11Y-012 BLOCKED).

## axe-core 4.14 (wcag2a, 2aa, 21a, 21aa, 22aa + best-practice)
13 templates × 3 viewports = 39 scans.
| Rule | Impact | Scans affected | Elements | Help | Sample |
|---|---|---:|---:|---|---|
| color-contrast | serious | 36/39 | 295 | Elements must meet minimum color contrast ratio thresholds | `<span class="rounded-full bg-promo-500 px-2 py-0.5 text-[11px] font-se` |
| heading-order | moderate | 24/39 | 24 | Heading levels should only increase by one | `<h3 class="mt-0.5 line-clamp-2 min-h-10 text-sm leading-5 font-semibol` |
| page-has-heading-one | moderate | 3/39 | 3 | Page should contain a level-one heading | `<html lang="bn" class="_1vjiYq_variable h-full">` |

Everything else axe checks passed on all templates (labels, button/link names, ARIA validity, landmarks, lang, document title, image alt presence, duplicate ids, etc.).

## Lighthouse accessibility (median): mobile-HOME 97; mobile-CATEGORY 95; mobile-PRODUCT 97; desktop-HOME 97; desktop-CATEGORY 95; desktop-PRODUCT 97

## Manual / scripted checks
| Check | Result |
|---|---|
| Keyboard tab traversal (home, 130 stops) | no trap, logical order, skip link first, focus visible (search input uses a border change) |
| Focus containment | address dialog 14/14, mobile menu 22/25, **image lightbox: no** (BUG-063) |
| Escape closes dialogs/menus/drawers | yes (all) |
| Focus restoration | yes (lightbox, address dialog) |
| Reduced motion | autoplay stops, animations ≈ 0 duration |
| Touch target size | **fail**: footer/breadcrumb links 19-23 px tall, dots 20 px wide (BUG-013) |
| Non-text contrast of form borders | **fail** 1.18:1 (BUG-065) |
| Text contrast | **fail**: promo badges, eyebrow labels, struck prices (BUG-060) |
| Text resize 200% (root font proxy) | **fail** overflow on 4/4 pages (BUG-064) |
| Reflow at 320 px / 400% zoom | pass |
| Error identification | text + role=alert + aria-invalid; **no aria-describedby/required** (BUG-030) |
| Live regions | toast aria-live=polite, quantity <output> polite |
| Headings | missing h1 on 6 private routes (BUG-007); skipped level on listings (BUG-061) |
| Document language | bn on all routes |
| Focus not obscured by sticky header | pass (only the skip link overlaps, by design) |
| Carousel | labelled controls, pause, inert inactive slides; swipe-only gap not applicable to AT |

## Open accessibility bugs
| Bug | Priority | Summary |
|---|---|---|
| BUG-060 | P3 | Colour-contrast failures: 11px white text on orange promo badges, .eyebrow promo-400 labels, strikethrough old prices |
| BUG-063 | P3 | Image lightbox does not contain focus (Tab leaves the dialog; page behind not inert; aria-modal absent) |
| BUG-013 | P3 | Small touch/click targets: footer and breadcrumb links 19-23px tall, carousel dots 20px wide |
| BUG-065 | P3 | Form control borders have ~1.2:1 contrast against the page (WCAG 1.4.11 needs 3:1) |
| BUG-064 | P3 | Layout overflows horizontally and clips text when the root font size is 200% (WCAG 1.4.4 proxy) |
| BUG-030 | P3 | Form fields lack required/aria-required/aria-describedby; some error messages have no id |
| BUG-007 | P3 | Account pages and the order-success page have no <h1> |
| BUG-061 | P4 | Heading order: product-card titles are <h3> directly under <h1> on listing pages |
| BUG-053 | P4 | Product-card images have empty alt text |
| BUG-020 | P3 | Desktop category nav has no active-page indicator |
| BUG-025 | P4 | Home tabs ignore Home/End keys |

## Result counts
{"PASS":152,"FAIL":109,"BLOCKED":1,"NOT_TESTED":0,"N/A":1}
