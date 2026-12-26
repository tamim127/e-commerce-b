# RESPONSIVE REPORT

Generated 2026-12-21T12:54:56.136Z. Chrome 159 with viewport emulation (NOT physical devices). Production build on localhost.

## Method
19 mandatory viewports × 13 page templates (247 loads): measured `scrollWidth` vs `clientWidth`, unclipped elements beyond the viewport, clipped text, header/nav state, logo, grid columns, footer columns. Neither `html` nor `body` uses `overflow-x: hidden` (verified), so a clean result is not produced by hiding overflow.

## Viewport matrix results
| Viewport | Templates | Horizontal overflow | Clipped text | Header | Tab bar | Category columns | Footer columns | Logo |
|---|---:|---|---:|---|---|---:|---:|---|
| 320x568 | 13 | none | 0 | hamburger | yes | 2 | 2 | 107x36 |
| 360x800 | 13 | none | 0 | hamburger | yes | 2 | 2 | 107x36 |
| 375x667 | 13 | none | 0 | hamburger | yes | 2 | 2 | 107x36 |
| 390x844 | 13 | none | 0 | hamburger | yes | 2 | 2 | 107x36 |
| 393x852 | 13 | none | 0 | hamburger | yes | 2 | 2 | 107x36 |
| 412x915 | 13 | none | 0 | hamburger | yes | 2 | 2 | 107x36 |
| 430x932 | 13 | none | 0 | hamburger | yes | 2 | 2 | 107x36 |
| 600x960 | 13 | none | 0 | hamburger | yes | 2 | 2 | 107x36 |
| 768x1024 | 13 | none | 0 | hamburger + actions | no | 3 | 2 | 131x44 |
| 820x1180 | 13 | none | 0 | hamburger + actions | no | 3 | 2 | 131x44 |
| 912x1368 | 13 | none | 0 | hamburger + actions | no | 3 | 2 | 131x44 |
| 1024x1366 | 13 | none | 0 | hamburger + actions | no | 4 | 4 | 131x44 |
| 1280x720 | 13 | none | 0 | mega menu + actions | no | 5 | 4 | 131x44 |
| 1366x768 | 13 | none | 0 | mega menu + actions | no | 5 | 4 | 131x44 |
| 1440x900 | 13 | none | 0 | mega menu + actions | no | 5 | 4 | 131x44 |
| 1536x864 | 13 | none | 0 | mega menu + actions | no | 5 | 4 | 131x44 |
| 1920x1080 | 13 | none | 0 | mega menu + actions | no | 5 | 4 | 131x44 |
| 2560x1440 | 13 | none | 0 | mega menu + actions | no | 5 | 4 | 131x44 |
| 3840x2160 | 13 | none | 0 | mega menu + actions | no | 5 | 4 | 131x44 |

**Result:** 0 horizontal overflow and 0 clipped text on all 247 loads.

## Breakpoint edges (-1 / exact / +1 px) for 640, 768, 1024, 1280, 1536
| Width | Header nav | Tab bar | Header actions | Category columns | Overflow |
|---|---|---|---|---:|---|
| 639 | hamburger | yes | no | 2 | none |
| 640 | hamburger | yes | no | 2 | none |
| 641 | hamburger | yes | no | 2 | none |
| 767 | hamburger | yes | no | 2 | none |
| 768 | hamburger | no | yes | 3 | none |
| 769 | hamburger | no | yes | 3 | none |
| 1023 | hamburger | no | yes | 3 | none |
| 1024 | hamburger | no | yes | 4 | none |
| 1025 | hamburger | no | yes | 4 | none |
| 1279 | hamburger | no | yes | 4 | none |
| 1280 | mega menu | no | yes | 5 | none |
| 1281 | mega menu | no | yes | 5 | none |
| 1535 | mega menu | no | yes | 5 | none |
| 1536 | mega menu | no | yes | 5 | none |
| 1537 | mega menu | no | yes | 5 | none |

Columns change exactly at 768 (2→3), 1024 (3→4) and 1280 (4→5); tab bar below 768; mega menu from 1280.

## Browser zoom (viewport simulation of a 1920×1080 screen; NOT true browser zoom)
| Zoom | CSS width | Home | Product | Checkout | Category |
|---|---:|---|---|---|---|
| 67% | 2866 | ok | ok | ok | ok |
| 75% | 2560 | ok | ok | ok | ok |
| 80% | 2400 | ok | ok | ok | ok |
| 90% | 2133 | ok | ok | ok | ok |
| 100% | 1920 | ok | ok | ok | ok |
| 110% | 1745 | ok | ok | ok | ok |
| 125% | 1536 | ok | ok | ok | ok |
| 150% | 1280 | ok | ok | ok | ok |
| 175% | 1097 | ok | ok | ok | ok |
| 200% | 960 | ok | ok | ok | ok |
| 400% | 480 | ok | ok | ok | ok |

400% (480 CSS px) reflows without horizontal scroll; 320 CSS px verified separately. A text-size test (root font 200%) overflows on 4/4 pages (BUG-064).

## Interaction at small sizes
- Mobile menu 320/375/768: fits, closes via Esc/outside/link (3/3).
- Filter drawer 320/375/768 and lightbox 320/375/768/1440: fit the viewport. Lightbox at 812×375 landscape does not (BUG-045).
- Sticky header pinned at all widths; mobile header+tab bar use ~40% of a 320×568 screen (BUG-017).
- Orientation (emulated rotation) and live resize 1440→320→1440: no overflow, columns reflow correctly.
- Touch: taps work; **hero swipe fails** (BUG-015).

## Findings
| Bug | Priority | Summary |
|---|---|---|
| BUG-002 | P3 | Mobile tab bar covers the footer's copyright line at the bottom of every page (375px) |
| BUG-015 | P2 | Hero carousel swipe never fires on touch devices (touch-action: auto -> pointercancel) |
| BUG-017 | P3 | Hero CTA is below the fold on 320x568 and fixed chrome takes ~40% of a small phone screen |
| BUG-045 | P3 | Image lightbox dialog is taller than a landscape phone viewport (top -4px, bottom 380px of 375px) |
| BUG-013 | P3 | Small touch/click targets: footer and breadcrumb links 19-23px tall, carousel dots 20px wide |
| BUG-064 | P3 | Layout overflows horizontally and clips text when the root font size is 200% (WCAG 1.4.4 proxy) |

## Limitations
No physical phones/tablets (RESP-035, RESP-026 virtual keyboard, RESP-028 safe-area insets are BLOCKED). Browser zoom is simulated by viewport size, not by the browser zoom feature.

## Result counts
{"PASS":635,"FAIL":14,"BLOCKED":3,"NOT_TESTED":0,"N/A":3} (RESP), {"PASS":44,"FAIL":0,"BLOCKED":0,"NOT_TESTED":0,"N/A":0} (ZOOM)
