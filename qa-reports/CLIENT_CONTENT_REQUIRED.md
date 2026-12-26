# CLIENT CONTENT REQUIRED

Nothing here was invented. In production mode, anything not supplied is **omitted** rather than replaced with placeholder text. In demo mode the placeholders remain, clearly fake.

## Bugs waiting on the owner

| ID | Pri | Title |
|---|---|---|
| BUG-005 | P2 | Backend and site URLs are hard-coded; no environment configuration; placeholder domain in metadata, sitemap and robots |
| BUG-010 | P2 | Placeholder business details are displayed to users |
| BUG-055 | P2 | Storefront catalogue is a public demo feed with prices derived from a placeholder USD→BDT rate of 120 |
| BUG-056 | P2 | Fabricated testimonials and unverified business claims shown as fact |
| BUG-057 | P2 | Privacy policy, terms and return policy are generated copy that needs legal review |

## Replacement checklist

| Item | Where it is set | Owner action |
|---|---|---|
| Public site URL | `NEXT_PUBLIC_SITE_URL` | set to the real domain before building (canonical, sitemap, robots, Open Graph) |
| Phone, email, address, support hours | `NEXT_PUBLIC_SUPPORT_PHONE/EMAIL/ADDRESS/HOURS` | supply real values; shown on footer, contact page, mobile menu, trust bar, legal pages, product help line |
| Pickup store name | `NEXT_PUBLIC_PICKUP_STORE` | supply, or remove the store-pickup option |
| Facebook / Instagram / YouTube | `NEXT_PUBLIC_FACEBOOK_URL` etc. | supply real profile URLs; links are hidden when empty |
| About-page figures | `SITE_CONFIG.stats` (empty in production) | add only figures the business can support |
| Flash-sale window | `NEXT_PUBLIC_FLASH_SALE_START/END` | ISO dates with +06:00; section stays hidden otherwise |
| Delivery times, delivery charges, free-shipping threshold, return period, coupon rules | `src/lib/checkout.ts`, `src/data/`, legal pages | confirm each against real operations |
| USD->BDT rate (120) and the DummyJSON feed | `src/services/remote/dummyjson.ts` | replace with real products and BDT prices from the backend |
| Product names/descriptions in Bengali | `src/data/product-names-bn.ts`, `product-descriptions-bn.ts` | machine-assisted translations of demo data; replace with the owner's catalogue |
| Customer reviews | demo feed | real reviews only, with moderation (backend) |
| Testimonials | `src/config/demo.ts` (demo only) | add real, consented testimonials if wanted |
| Logo, brand imagery, footer background | `public/brand/` | confirm licence/ownership of the footer image and any generated product art |
| Privacy policy, terms, return policy | `src/components/static/legal-page.tsx` and pages | have a lawyer review and fill in business name, registration, grievance contact |
| Trade licence / VAT / company name in footer | not present | add if legally required |
