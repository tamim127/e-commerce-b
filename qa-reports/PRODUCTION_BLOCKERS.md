# PRODUCTION BLOCKERS

Nothing here can be closed by more frontend code. Ordered by what stops a real customer from buying.

| # | Blocker | Type | Owner | Evidence | Exact action |
|---|---|---|---|---|---|
| 1 | No authentication, order submission, payment or email (BUG-009) | backend | backend developer | production-mode build: every such form shows "service not available yet"; demo mode is simulated | implement the endpoints in API_CONTRACT_REQUIREMENTS.md, replace the adapter bodies, run the browser suites against it |
| 2 | Payments: cash-on-delivery is a label; no gateway, no server-side confirmation | backend + business | owner + backend | SHOP-022..033 BLOCKED | choose a gateway; server confirms payment; frontend shows paid only from that response |
| 3 | No real catalogue, prices, stock, reviews (BUG-055) | content/backend | owner | production mode renders an empty catalogue (verified) | provide products via API_BASE_URL /products or import |
| 4 | Placeholder business details (BUG-010), unverified claims (BUG-056) | content | owner | production build hides placeholders; trust-bar claims (delivery times, 7-day returns) remain | fill NEXT_PUBLIC_* values; confirm or remove each claim (CLIENT_CONTENT_REQUIRED.md) |
| 5 | Legal pages are generated copy (BUG-057) | legal | owner + lawyer | AI-027 FAIL | review privacy, terms, returns; add company/registration details |
| 6 | Site URL, domain, TLS, HSTS, CDN, redirects | hosting | owner/devops | env-driven URL verified with a test host; DEPLOY-* BLOCKED | set NEXT_PUBLIC_SITE_URL, enable HSTS at the edge, configure CDN and compression |
| 7 | Monitoring, alerting, analytics with consent, backups, rollback drill (BUG-068) | hosting | owner/devops | reporting hook + docs/DEPLOYMENT.md exist; no provider | pick providers; set NEXT_PUBLIC_ERROR_REPORT_URL; rehearse a rollback |
| 8 | Spam/abuse protection and rate limits (BUG-033) | backend | backend developer | no server-side validation exists | CAPTCHA/rate limiting on public forms; server-side validation |
| 9 | Guest orders not linked to accounts (BUG-066), cache invalidation (BUG-042) | backend | backend developer | no server records | order ownership model; revalidation webhook |
| 10 | Real-device, real-Safari and screen-reader testing | QA | owner/QA | Playwright WebKit, Chromium, Firefox, Edge only; 60 BROWSER instances BLOCKED | test on iPhone/Android hardware and NVDA/VoiceOver before launch |
| 11 | Mobile LCP above target on home and category (BUG-059) | performance | design + frontend | Lighthouse mobile LCP 3.56 s / 3.35 s | decide on font weights/payload trade-offs (PERFORMANCE_OPTIMIZATION_REPORT.md); re-measure on the deployed site with the real CDN |
| 12 | Typeface weights (BUG-043) | design decision | owner | 8 font files, ~190 KB | approve a variable font or fewer weights |
| 13 | Native-speaker review of Bengali copy | content | owner | LANG-* BLOCKED | have a Bengali editor review UI strings and the legal copy |
| 14 | CI has never run remotely | process | owner | .github/workflows/ci.yml present; nothing pushed | push to a branch and confirm the workflow passes |

## Not blockers (for completeness)

Accessibility automation is clean (axe 0 violations, WCAG 2.2 AA rules); this is not a conformance claim and needs a manual review. ESLint peer-range warnings (BUG-001) are cosmetic and upstream.
