# API: admin dashboard, settings, content, communication (Agent 06)

Base path `/api/v1`. Conventions (errors, `Page<T>`, money in Taka, ISO dates) are in `engineering/API_CONTRACTS.md`. Every `/admin/*` route needs a session (`kb_session`) and the listed permission; 401 `UNAUTHENTICATED` without a session, 403 `FORBIDDEN` without the permission. Every staff mutation writes an `AuditLog` row (`actorId`, `action`, `entityType`, `entityId`, `metadata`, `ip`, `userAgent`, `requestId`).

Code: `backend/src/modules/{admin-dashboard,settings,content,communication}`. Tests: unit `*.spec.ts` next to the code, e2e `backend/test/a06-admin.e2e-spec.ts`.

## Dashboard (`dashboard:read`)

| Method | Path | Response |
|---|---|---|
| GET | `/admin/dashboard/overview` | `{ generatedAt, timezone, revenueDefinition, orders:{total,today,open,pendingPayment}, revenue:{allTime,today,last30Days: {gross,refunded,net,orders}}, customers:{total,newLast30Days}, products:{total,active,lowStock}, inbox:{newContactMessages,pendingReviews}, recentOrders[8]:{orderNumber,customerName,total,status,paymentStatus,paymentProvider,itemCount,placedAt} }` |
| GET | `/admin/dashboard/sales-trend?days=7\|14\|30\|90` (default 30) | `{ days, timezone:"Asia/Dhaka", points:[{date:"YYYY-MM-DD", orders, revenue}], totals:{orders,revenue} }` (every day present, zeros filled). Other `days` -> 400 |
| GET | `/admin/dashboard/low-stock?limit=50` (1..200) | `{ total, items:[{productId, variantId\|null, name, slug, variantLabel, sku, stock, threshold, status}] }` |

### Revenue definition (exact)

An order **counts** when `status NOT IN (CANCELLED, RETURNED)` AND (`paymentStatus IN (PAID, PARTIALLY_REFUNDED)` OR (`paymentProvider = COD` AND `status = DELIVERED`)).
`gross = SUM(grandTotal)` of counted orders; `refunded = SUM(Refund.amount WHERE Refund.status = SUCCEEDED)` of counted orders; `net = gross - refunded`. Orders are bucketed by `placedAt` in Asia/Dhaka (UTC+6). Fully `REFUNDED` orders and unpaid/undelivered COD orders do not count. "today" / "last 30 days" are Asia/Dhaka calendar days. Customers = non-deleted users holding the `customer` role. Low stock = non-archived, non-deleted products without active variants whose `stock <= Product.lowStockThreshold`, plus active variants whose `stock <=` their product's threshold.

All figures are live queries; an empty database returns zeros and empty arrays.

## Audit log viewer (`audit:read`)

- `GET /admin/audit-logs?actorId&action&entityType&entityId&from&to&page&pageSize` -> `Page<{ id, action, entityType, entityId, metadata, ip, requestId, createdAt, actor:{id,fullName,email}|null }>`, newest first. `action` ending in `.` is a prefix filter (`order.`).
- `GET /admin/audit-logs/facets` -> `{ entityTypes[], actions[] }` for filter dropdowns.

## Settings

- `GET /admin/settings` (`settings:write`) -> `{ settings: {storeName, storeNameEn, tagline, contactEmail, contactPhone, supportHours, address, socialFacebook, socialInstagram, socialYoutube, socialTiktok, socialLinkedin, seoDefaultTitle, seoDefaultDescription, seoOgImageUrl}, updatedAt|null }`. All defaults are `""` (never invented). Stored in `BusinessSetting` (key = the camelCase name above).
- `PUT /admin/settings` (`settings:write`) partial body of the same keys; `""` clears a value. Validation: emails, `https?://` URLs for social links, phone `^\+?[0-9][0-9 -]{5,18}$`, OG image `https?://...` or `/media/...`, length limits. Unknown keys -> 400. Only changed keys are written; one audit row `settings.update` with `{changes:[{key,from,to}]}`.
- `GET /content/site` (public) -> `{ storeName, storeNameEn, tagline, contact:{email,phone,address,supportHours}, social:{facebook,instagram,youtube,tiktok,linkedin}, seo:{defaultTitle,defaultDescription,ogImageUrl} }`, `null` for anything not configured.

## Content (`content:write` for all admin routes)

Pages / policies (`Page` model; `body` is plain text / Markdown and must be rendered as text, never raw HTML):
- `GET /admin/content/pages?q&status=DRAFT|PUBLISHED&page&pageSize` -> `Page<{id,slug,title,status,publishedAt,createdAt,updatedAt}>`
- `GET /admin/content/pages/:id`, `POST /admin/content/pages {slug, title, body, seoTitle?, seoDescription?, status?}` (201), `PATCH /admin/content/pages/:id` (partial), `DELETE /admin/content/pages/:id` (204). Slug `^[a-z0-9]+(-[a-z0-9]+)*$`; duplicate slug -> 409 `CONFLICT` with `fieldErrors.slug`. First publish sets `publishedAt`.
- Public `GET /content/pages/:slug` -> `{slug,title,body,seoTitle,seoDescription,publishedAt,updatedAt}`; 404 unless PUBLISHED.

Hero banners (`ContentBlock` type `HERO_BANNER`):
- `GET /admin/content/banners` -> `HeroBanner[]` `{id,title,subtitle,imageUrl,mobileImageUrl,linkUrl,ctaLabel,altText,position,active,startsAt,endsAt,createdAt,updatedAt}` ordered by position.
- `POST /admin/content/banners` (201), `GET|PATCH|DELETE /admin/content/banners/:id`, `PUT /admin/content/banners/order {ids:[...]}`. `imageUrl` must be a `/media/...` path (from A04's `POST /admin/media`) or `https?://` URL; `linkUrl` an internal path (`/x`, not `//x`) or `https?://` URL; `altText` required; `endsAt > startsAt`.

Home sections (`ContentBlock` type `HOME_SECTION`):
- `GET /admin/content/home-sections`, `POST` (201), `GET|PATCH|DELETE /:id`, `PUT /admin/content/home-sections/order {ids}`. Body `{key, title, subtitle?, type, config, position?, enabled?}`; key unique (409). `type`/`config`:
  - `PRODUCT_LIST`: `{source: featured|new|bestseller|deals|category|manual, categorySlug? (category), productIds? (manual, 1-24 uuids), limit 1-24 (default 8)}`
  - `CATEGORY_GRID`: `{categorySlugs?: string[], limit 1-24}`
  - `RICH_TEXT`: `{body: string <= 5000}`

Public `GET /content/home` -> `{ heroBanners:[{id,title,subtitle,imageUrl,mobileImageUrl,linkUrl,ctaLabel,altText}] (active and inside their window), sections:[{id,key,title,subtitle,type,config}] (enabled) }`. The storefront resolves products for a section from its `config` via A04's catalogue API.

Marketing banners/flash sales remain A04's `/admin/campaigns` (`Campaign` type BANNER / FLASH_SALE).

## Communication

Public (rate limit 5 requests / 10 min / IP per endpoint via `@nestjs/throttler`, 429 `RATE_LIMITED` + `Retry-After`; the store is per process, use a shared store before running several API instances):
- `POST /contact {name, email, phone?, subject, message, website?}` -> 202 `{status:"received"}`. `phone` normalised to `01XXXXXXXXX`. `website` is a honeypot: when filled the request is acknowledged identically and NOT stored (bot trap, not a fake success for people: the field is hidden from humans).
- `POST /newsletter {email, source?, website?}` -> 202 `{status:"pending_confirmation"}` for every address (no enumeration). New/pending/unsubscribed addresses get a fresh confirmation mail (`newsletter-confirm` template via `MailService.send`, outbox in dev/test) with link `${APP_URL}/newsletter/confirm?token=<token>` valid 48 h; already confirmed addresses get nothing. Tokens are stored as SHA-256 hashes only.
- `GET /newsletter/confirm?token=` -> `{status:"CONFIRMED", email (masked), unsubscribeToken}`; invalid/expired/used -> 400 `TOKEN_INVALID`.
- `POST /newsletter/unsubscribe {token}` -> `{status:"UNSUBSCRIBED"}` (idempotent); unknown token -> 400 `TOKEN_INVALID`. A future campaign sender must rotate `unsubscribeTokenHash` and include the new token in each mail.

Admin:
- `GET /admin/contact-submissions?status&q&from&to&page&pageSize` (`communication:read`) -> `Page<{id,name,email,phone,subject,status,createdAt,resolvedAt}>`
- `GET /admin/contact-submissions/:id` (`communication:read`) -> full row + `handledBy`
- `PATCH /admin/contact-submissions/:id {status?, internalNote?}` (`communication:write`). Workflow: NEW -> IN_PROGRESS|RESOLVED|SPAM; IN_PROGRESS -> RESOLVED|SPAM|NEW; RESOLVED -> IN_PROGRESS (reopen); SPAM -> NEW. Other changes -> 409 with `fieldErrors.status`. RESOLVED sets `resolvedAt`.
- `GET /admin/newsletter-subscribers?status&q&page&pageSize` (`communication:read`)
- `GET /admin/newsletter-subscribers/export` (`communication:read`) -> `text/csv` (UTF-8 BOM) of CONFIRMED subscribers: `email,confirmed_at,consent_at,source`; formula-injection safe; audited as `newsletter.export`.
- `POST /admin/newsletter-subscribers/:id/unsubscribe` (`communication:write`).

Review moderation is A04's `GET /admin/reviews`, `PATCH /admin/reviews/:id`.

## Permission matrix (seeded roles)

| Area | admin | support | catalog_manager | order_manager |
|---|---|---|---|---|
| Dashboard (`dashboard:read`) | yes | yes | no | no |
| Settings (`settings:write`) | yes | no | no | no |
| Content (`content:write`) | yes | no | yes | no |
| Contact/newsletter read / write | yes | yes / yes | no | no |
| Audit log (`audit:read`) | yes | no | no | no |
