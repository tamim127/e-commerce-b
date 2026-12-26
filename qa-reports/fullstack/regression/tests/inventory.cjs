const fs = require("fs"), path = require("path");
const R = path.resolve(__dirname, ".."); const crawl = require(R + "/logs/crawl.json").filter((x) => x.vp === "1440x900");
const rows = crawl.map((x) => `| ${x.route} | ${x.status} | ${x.title.replace(/\|/g, "/")} | ${x.h1} | ${x.links} | ${x.buttons} | ${x.forms} | ${x.inputs} | ${x.jsonld} |`).join("\n");
const md = `# PROJECT INVENTORY

Generated ${new Date().toISOString()} from the production build (http://localhost:3209) and repository inspection.

## Stack
Next.js 16.5.1 App Router, React 19.3.1, TypeScript strict, Tailwind 4.3.3, shadcn (base-nova) on @base-ui/react, zustand (persist), react-hook-form + zod, sonner. Package manager npm. Data: DummyJSON public API (server-side, cached 1h) with local mock fallback. Language: Bengali only. Currency BDT.

## Routes (35 loaded; status/title/H1/links/buttons/forms/inputs/JSON-LD at 1440x900)
| Route | HTTP | Title | H1 | Links | Buttons | Forms | Inputs | JSON-LD |
|---|---:|---|---:|---:|---:|---:|---:|---:|
${rows}

Sitemap lists 209 URLs: 9 static, 16 category (11 top + 5 sub), 184 product. Dynamic templates: /category/[slug], /product/[slug], /account/orders/[id]. Route handlers: /api/search/suggestions (GET), /sitemap.xml, /robots.txt, icons.

## Dynamic representatives
- Categories: fashion (46 products), electronics (38), books (0 products, empty state), men-clothing (sub-category), does-not-exist (missing).
- Products: first (id 1), 5th, 41st, 101st, last, does-not-exist.
- Orders: /account/orders/does-not-exist (missing record). Real order requires a completed simulated checkout.
- Boundary: empty search, no-result search (zzzzqqq), Bengali query.

## Forms (13 source files with forms)
login, register, forgot-password, contact, newsletter (home), coupon (cart), checkout (multi-field address + payment), search bar, account profile, account addresses (dialog), track-order, listing filter panel (+ mobile filter drawer), address fields (shared).

## Modals / drawers / dropdowns
Mobile navigation sheet, mobile filter drawer, product gallery lightbox dialog, address add/edit dialog, desktop mega menu (two-pane), search suggestions dropdown (combobox), sort select.

## Interactive components
Hero carousel (autoplay, pause, prev/next, dots, swipe), flash-sale countdown timer, home product tabs, product swipe rails (mobile), product gallery + thumbnails, variant picker, quantity selector, wishlist heart (cards + product page), add-to-cart / buy-now, sticky mobile buy bar, mobile bottom tab bar, announcement bar (dismiss), cart quantity/remove/coupon, filter panel, pagination.

## User roles
Guest; "signed-in customer" (SIMULATED: localStorage only, any email/password accepted). No admin role.

## Languages
bn only (<html lang="bn">). No switcher, no locale routes.

## Integrations
DummyJSON (real, public, read-only). Everything else is simulated (auth, orders, contact, newsletter, password reset, payments). No CMS, no Wix, no booking, no analytics, no error monitoring.

## Critical business journeys
1. Browse home -> category -> product -> add to cart -> cart -> checkout -> order success -> order history.
2. Search (suggestions + results page).
3. Register/login -> profile/addresses -> orders -> logout.
4. Contact inquiry and newsletter sign-up.
5. Wishlist add/remove and persistence.
6. Coupon application.

## Test coverage matrix (planned instance dimensions)
| Dimension | Values |
|---|---|
| Viewports | 19 mandatory widths (Phase 03); crawl uses 375/768/1440 for all routes |
| Browsers | Chromium(PW), Chrome 159, Edge 159, Firefox 155 (PW), WebKit 26.6 (PW, emulation only) |
| Real devices | none available -> BLOCKED |
| Languages | bn only |
| Roles | guest, simulated customer |
`;
fs.writeFileSync(R + "/PROJECT_INVENTORY.md", md); console.log("inventory written", crawl.length, "routes");
