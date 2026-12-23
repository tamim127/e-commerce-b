const fs = require("fs"), path = require("path"), { execSync } = require("child_process"); const L = require("./lib.cjs"); const R = path.resolve(__dirname, ".."); const ROOT = path.resolve(R, "..");
const db = L.load(); const S = L.summary(db); const inst = Object.values(db.instances); const c = S.counts;
const total = inst.length, na = c["N/A"], pass = c.PASS, fail = c.FAIL, blocked = c.BLOCKED, nt = c.NOT_TESTED;
const applicable = total - na, executed = pass + fail; const cov = ((executed / applicable) * 100).toFixed(1), rate = ((pass / executed) * 100).toFixed(1);
const head = execSync("git rev-parse --short HEAD", { cwd: ROOT }).toString().trim(); const dirty = execSync("git status --short", { cwd: ROOT }).toString().split("\n").filter((l) => l && !l.includes("qa-reports") && !l.includes("FRONTEND_PRODUCTION_QA")).length;
const bs = Object.values(S.baseStatus); const bc = (f) => bs.filter(f).length;
const CATS = [["Project Discovery", (i) => i.base.startsWith("DISC")], ["Application Health", (i) => i.base.startsWith("BUILD")], ["UI Design", (i) => i.base.startsWith("UI-")], ["Responsiveness", (i) => i.base.startsWith("RESP")], ["Browser Zoom", (i) => i.base.startsWith("ZOOM")], ["Navigation", (i) => i.base.startsWith("NAV")], ["Functionality", (i) => i.base.startsWith("FUNC")], ["Forms", (i) => i.base.startsWith("FORM")], ["Error States", (i) => i.base.startsWith("STATE")], ["API Integration", (i) => /^(API|HTTP)-/.test(i.base)], ["Edge Cases", (i) => i.base.startsWith("EDGE")], ["Performance", (i) => i.base.startsWith("PERF")], ["Cross-Browser", (i) => i.base.startsWith("BROWSER")], ["Accessibility", (i) => i.base.startsWith("A11Y")], ["Technical SEO", (i) => i.base.startsWith("SEO")], ["Security Review", (i) => i.base.startsWith("SEC")], ["Code Quality", (i) => i.base.startsWith("CODE")], ["AI Code Audit", (i) => i.base.startsWith("AI-")], ["Wix Headless", (i) => i.base.startsWith("WIX")], ["Multilingual", (i) => i.base.startsWith("LANG")],
  ["E-commerce", (i) => i.base.startsWith("SHOP") && !/SHOP-(014|015|016|017|018|019|020|028|031|039|022|023|024|025|026|029|033)$/.test(i.base)], ["Booking", (i) => /SHOP-(014|015|016|017|018|019|020|028|031|039)$/.test(i.base)], ["Payment", (i) => /SHOP-(022|023|024|025|026|029|033)$/.test(i.base)], ["Console and Network", (i) => i.base.startsWith("DEV")], ["Automated Testing", (i) => i.base.startsWith("AUTO")], ["Product Experience", (i) => i.base.startsWith("UX")], ["User Journeys", (i) => i.base.startsWith("JOURNEY")], ["Deployment", (i) => i.base.startsWith("DEPLOY")], ["Regression", (i) => i.base.startsWith("REG")]];
const label = (x) => (x.FAIL ? "FAIL" : x.BLOCKED || x.NOT_TESTED ? (x.PASS ? "PARTIAL" : "BLOCKED") : x.PASS ? "PASS" : "N/A");
const EVID = { "Project Discovery": "PROJECT_INVENTORY.md", "Application Health": "logs/build-*.log", "UI Design": "screenshots/, logs/ui-*.json", Responsiveness: "RESPONSIVE_REPORT.md", "Browser Zoom": "RESPONSIVE_REPORT.md (simulated)", Navigation: "logs/nav*.json", Functionality: "logs/func-*.json", Forms: "logs/forms*.json", "Error States": "logs/state2.json, api-modes.json", "API Integration": "INTEGRATION_REPORT.md", "Edge Cases": "logs/edge-*.json", Performance: "PERFORMANCE_REPORT.md", "Cross-Browser": "logs/xbrowser.json, screenshots/xb-*", Accessibility: "ACCESSIBILITY_REPORT.md", "Technical SEO": "logs/crawl.json, product.html", "Security Review": "BUG_REPORT.md (BUG-009/047/048/054)", "Code Quality": "src greps (this run)", "AI Code Audit": "BUG-009/031/036/055/056/057", "Wix Headless": "N/A: no Wix", Multilingual: "logs/lang.json", "E-commerce": "logs/shop-oos.json, journey.json", Booking: "N/A: no booking", Payment: "none exists", "Console and Network": "logs/dev-net.json", "Automated Testing": "qa-reports/tests/*.cjs", "Product Experience": "screenshots/journey-*", "User Journeys": "logs/journey.json", Deployment: "none deployed", Regression: "REGRESSION_REPORT.md" };
const bugs = Object.values(db.bugs); const bp = (p) => bugs.filter((b) => b.priority === p).length;
const lh = require("../logs/lighthouse-summary.json"), pb = require("../logs/perf-browser.json"), st = require("../logs/state2.json");
const open = (p) => bugs.filter((b) => b.priority === p);
let f = `# FINAL QA REPORT — Production Readiness

Generated ${new Date().toISOString()} · Protocol: FRONTEND_PRODUCTION_QA.md v1.0 · Mode: audit and verification (no application code was modified)

## 8. Final release decision (summary first)

# NO-GO

**Supporting evidence**
- **1 open P1 (BUG-009):** every server-facing flow is simulated. Login accepts any credentials (even a password of eight spaces); registration, password reset, contact, newsletter and checkout show success messages while nothing is sent or stored (verified: 0 network writes, success even when the browser is offline). Orders live only in localStorage.
- **Critical journeys are not real:** a customer cannot place a paid order, create a real account or reach the business. No payment integration, sandbox, email service or backend exists, so every payment/order/CRM/notification test is BLOCKED or FAIL.
- **Unverified business content (P2):** demo catalogue with an invented USD→BDT rate (BUG-055), fabricated testimonials and unverified delivery/return claims (BUG-056), unreviewed legal text (BUG-057), placeholder phone/email/social links/domain (BUG-010, BUG-005), seeded demo orders in every browser (BUG-031), a hard-coded flash sale that ends 2026-12-31 and then stays on screen (BUG-046), silent fallback to sample data when the API fails (BUG-036), first-request HTTP 200 for unknown products (BUG-003).
- **Insufficient evidence for a safe release:** no physical-device, Safari/iOS/Android, real-network, deployed (HTTPS/CDN) or screen-reader testing was possible.

What is in good shape: production build (0 warnings), 59 unit tests, 0 horizontal overflow across 19 viewports × 13 templates, identical behaviour on Chrome/Edge/Chromium/Firefox/WebKit-emulation, 0 axe violations beyond contrast/heading rules, desktop Lighthouse 100, 0 broken internal links, 0 console errors, no secrets in the bundle, 0 npm advisories. The frontend is a strong **prototype**; the blockers are about what sits behind it.

## 1. Executive summary
| Item | Value |
|---|---|
| Project | new-ecommerce / ক্রয়বেলা (KroyBela), Bengali multi-category store for Bangladesh |
| Framework | Next.js 16.5.1 (App Router, Turbopack, Cache Components), React 19.3.1, TypeScript strict, Tailwind 4.3.3, shadcn(base-nova)/@base-ui, zustand, react-hook-form + zod |
| Tested revision | git HEAD ${head} + uncommitted working tree (${dirty} application files modified/untracked: mobile tab bar, mega menu, footer, product rails). Nothing is committed |
| Testing date | 2026-12-21 |
| Environments | Local production build (next build + next start, http://localhost:3209); a pre-existing next dev instance (port 3000) for dev-mode checks; QA-only simulated servers on ports 3110-3172 (fetch stubs). **Not production, not staging** |
| Pages discovered | 22 page route templates; 209 sitemap URLs (9 static, 16 categories, 184 products) |
| Pages tested | 35 representative routes × 3 viewports (105 loads), 13 templates × 19 viewports (247 loads), all 209 sitemap URLs (HTTP), 90 internal links |
| Components tested | header, mega menu, mobile menu, tab bar, hero carousel, tabs, product cards, filters, sort, pagination, gallery + lightbox, quantity, cart, coupon, checkout, 10 forms, dialogs/drawers, toasts, wishlist, footer |
| Browsers tested | Chrome 159, Edge 159, Chromium 153 (Playwright), Firefox 155 (Playwright), WebKit 26.6 (Playwright; **emulation, not Safari**) |
| Viewports tested | 19 mandatory + 15 breakpoint edges + 5 landscape + 11 zoom simulations (viewport-based) |
| Languages tested | Bengali only (the only language) |
| Integrations tested | DummyJSON product feed (real, read-only), /api/search/suggestions; everything else is simulated (see INTEGRATION_REPORT.md) |

## 2. Test execution summary
Checklist items: **${S.baseIds.length}** (every one has at least one recorded result). Test **instances** (item × page/viewport/browser/vector): **${total}**.

| Metric | Result |
|---|---:|
| Total planned test instances | ${total} |
| Passed | ${pass} |
| Failed | ${fail} |
| Blocked | ${blocked} |
| Not tested | ${nt} |
| Pending | 0 |
| In progress | 0 |
| Not applicable | ${na} |
| Applicable tests (total − N/A) | ${applicable} |
| Executed tests (PASS + FAIL) | ${executed} |
| Applicable coverage (executed ÷ applicable) | ${cov}% |
| Executed pass rate (PASS ÷ executed) | ${rate}% |

Blocked and not-tested applicable cases stay in the coverage denominator; retests are not counted as extra cases. A FAIL instance usually repeats one defect across pages/viewports: the **${bugs.length} distinct bugs** below are the meaningful number.

Checklist-item view (${S.baseIds.length} items): ${bc((x) => x === "PASS")} PASS, ${bc((x) => x === "PASS(partial)")} PASS with some blocked/not-tested variants, ${bc((x) => x === "FAIL")} with at least one FAIL, ${bc((x) => x === "BLOCKED")} BLOCKED, ${bc((x) => x === "NOT_TESTED")} NOT_TESTED, ${bc((x) => x === "N/A")} N/A, ${bc((x) => x === "PENDING")} PENDING.

## 3. Bugs by severity
| Priority | Open | Fixed and verified |
|---|---:|---:|
| P0 Critical | 0 | 0 |
| P1 High | ${bp("P1")} | 0 |
| P2 Medium | ${bp("P2")} | 0 |
| P3 Low | ${bp("P3")} | 0 |
| P4 Enhancement | ${bp("P4")} | 0 |

Full detail in BUG_REPORT.md. P1/P2 list:
${[...open("P1"), ...open("P2")].map((b) => `- **${b.id} (${b.priority})** ${b.title}`).join("\n")}

## 4. Category summary
| Category | Status | PASS | FAIL | BLOCKED | NOT_TESTED | N/A | Evidence |
|---|---|---:|---:|---:|---:|---:|---|
${CATS.map(([n, fn]) => { const x = { PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0, "N/A": 0 }; inst.filter(fn).forEach((i) => x[i.status]++); return `| ${n} | ${label(x)} | ${x.PASS} | ${x.FAIL} | ${x.BLOCKED} | ${x.NOT_TESTED} | ${x["N/A"]} | ${EVID[n]} |`; }).join("\n")}

## 5. Performance summary (lab, localhost; details in PERFORMANCE_REPORT.md)
| Measure | Mobile (Home / Category / Product) | Desktop |
|---|---|---|
| Lighthouse performance | ${lh["mobile-HOME"].median.perf} / ${lh["mobile-CATEGORY"].median.perf} / ${lh["mobile-PRODUCT"].median.perf} | ${lh["desktop-HOME"].median.perf} / ${lh["desktop-CATEGORY"].median.perf} / ${lh["desktop-PRODUCT"].median.perf} |
| LCP | ${(lh["mobile-HOME"].median.lcp / 1000).toFixed(2)} / ${(lh["mobile-CATEGORY"].median.lcp / 1000).toFixed(2)} / ${(lh["mobile-PRODUCT"].median.lcp / 1000).toFixed(2)} s (target ≤ 2.5) | ${(lh["desktop-HOME"].median.lcp / 1000).toFixed(2)} s |
| INP | **not measured** (no field data / real interaction); TBT ${lh["mobile-HOME"].median.tbt} / ${lh["mobile-CATEGORY"].median.tbt} / ${lh["mobile-PRODUCT"].median.tbt} ms | TBT 0 ms |
| CLS | 0 / 0 / 0 (0.157 under Slow-4G + 4x CPU) | 0 |
| TTFB | 8-12 ms (loopback, not representative) | |
| JavaScript size | 378 KB gzip (1,173 KB raw) across all chunks | |
| Largest images | optimised product images ≤ 73 KB; source logo 569 KB PNG (served ~12 KB); favicon 43 KB fetched per page | |
| Slowest API responses | normal: server-cached; during an upstream outage each uncached request waits up to 8 s (timeout) before falling back | |
| Main bottlenecks | LCP image lazy/unprioritised (BUG-059), Slow-4G CLS (BUG-041), 10 font files (BUG-043), unused JS (BUG-062) | |

## 6. Outstanding blockers
| What could not be tested | Why / missing dependency | Access or environment required | Journey affected | Release affected |
|---|---|---|---|---|
| Real payment (success/failure/cancel/retry), payment confirmation | No payment integration or sandbox exists | Gateway sandbox credentials (e.g. bKash/SSLCommerz) + backend | Checkout | **Yes** |
| Order/booking persistence, order history, CRM, confirmation emails, notifications | No backend, CRM or email service | NestJS API + MongoDB + mail provider (sandbox) | Checkout, contact, newsletter, account | **Yes** |
| Server-side validation, authorization, sessions, rate limiting, spam protection | No server exists | Backend | Auth, forms | **Yes** |
| Safari desktop, Safari iOS, Chrome Android, Samsung Internet, physical devices, safe-area insets, virtual keyboard | No Mac, iPhone, Android device or simulator | Physical devices or BrowserStack-type access | All mobile journeys | Yes (risk) |
| Screen-reader walkthrough (NVDA/JAWS/VoiceOver) | None available | AT software/testers | All | Yes (risk) |
| HTTPS, domain, CDN, www/non-www, incognito production smoke test, Search Console, monitoring | Site not deployed | Staging/production URL + DNS + access | All | Yes |
| Data-extreme catalogue tests (300-char titles, 5,000-char descriptions, no images, zero price, 1,000 items) | Build-time cached catalogue masked the injected test feed | A clean rebuild with injected data (would overwrite .next) or a staging data set | Listing/product pages | Low |
| Product variants | None of the 184 live products has variants | Real catalogue with variants | Product, cart | Medium |
| Native-speaker Bengali review (spelling, tone, legal text) | Not automatable | Bengali reviewer | All content | Yes |
| True browser zoom and real-network field metrics (INP, CrUX) | Simulated only / no traffic | Browser UI and real users | Performance | Low |
| BUG-037 intermittent /category/fashion 404 on fresh servers | Not reproducible after ~18:20 | Repeat on the deployment target | Category | Unknown |

## 7. Recommended fixes
### Immediate (production-blocking)
1. **BUG-009:** build the real backend flows (auth, orders, contact, newsletter, password reset) and remove or clearly label every simulation; until then keep the site non-public or visibly "demo".
2. **BUG-055 / BUG-031 / BUG-056 / BUG-057 / BUG-010 / BUG-005:** replace the demo catalogue, seeded orders, invented testimonials/claims, placeholder contact data, legal text and example.com domain with real, owner-approved content (the owner has said these details will be supplied).
3. **BUG-036 / BUG-003 / BUG-046:** stop silently serving sample data on API failure (surface/alert it), return real 404s on the first request, and drive promotions/coupons from data instead of hard-coded 2026-12-31 dates.

### Before release
- **BUG-002** footer hidden behind the mobile tab bar; **BUG-015** hero swipe (add touch-action: pan-y); **BUG-059** prioritise the LCP image (mobile LCP > 2.5 s); **BUG-060/065/013/063/064** contrast, control borders, touch targets, lightbox focus, 200% text size; **BUG-030** required/aria-describedby; **BUG-048** security headers; **BUG-047** escape JSON-LD; **BUG-054** clear PII on logout; **BUG-029** accept +880/Bengali-digit phone numbers; **BUG-051/052** canonical, noindex for private pages, Open Graph defaults; **BUG-018/019/020** scroll restoration, branded 404 shell, active nav state; **BUG-035/038/040** resilient mapper, image fallback, malformed-URL 500s.
- Add a post-deploy smoke test for all 16 category and 184 product URLs and run the cross-device matrix on real hardware.

### After release
Remaining P3/P4 items in BUG_REPORT.md (cross-tab sync, confirm-before-clear, announcement persistence, tab Home/End keys, dead code, README/rollback docs, optional offline page, on-demand revalidation).

## Final release approval checklist
- [${bp("P0") === 0 ? "x" : " "}] Zero open P0 issues.
- [ ] Zero open P1 issues. (BUG-009 open)
- [ ] All critical user journeys passed. (registration/login/payment/orders are simulated)
- [x] No unexplained critical runtime errors.
- [x] No broken critical links.
- [ ] No fake business functionality.
- [x] Production build successful.
- [ ] Required responsive tests passed. (pass on emulation; physical devices BLOCKED)
- [ ] Required browser tests passed. (Safari/iOS/Android/Samsung BLOCKED)
- [ ] Required physical-device testing completed.
- [ ] Required backend integrations verified.
- [ ] Required payment flows verified in sandbox.
- [ ] Required forms verified end to end.
- [ ] Accessibility blockers resolved. (no P1/P2; several P3 open)
- [ ] Security blockers resolved.
- [x] Performance risks reviewed. (mobile LCP target missed; documented)
- [x] Regression testing completed where applicable.
- [ ] Rollback procedure documented.
- [x] Outstanding risks documented.
- [x] Final evidence reviewed.

## Report files (all under qa-reports/)
QA_PROGRESS.md, PROJECT_INVENTORY.md, TEST_RESULTS.md (${total} instance rows), BUG_REPORT.md, RESPONSIVE_REPORT.md, PERFORMANCE_REPORT.md, ACCESSIBILITY_REPORT.md, INTEGRATION_REPORT.md, REGRESSION_REPORT.md, FINAL_QA_REPORT.md, screenshots/, logs/ (results.json is the machine-readable source of truth), tests/ (reusable QA scripts and an isolated package.json; its node_modules holds playwright-core 1.63.0, axe-core, lighthouse). Re-run with: build + \`npx next start -p 3209\`, then \`node qa-reports/tests/<script>.cjs\`.

## Notes on honesty and limits
- Emulated viewports and emulated WebKit are **not** physical-device or real-Safari testing. Zoom results are viewport simulations.
- Results come from localhost, not production; no field data exists.
- Simulated-upstream results (failure modes, HTTP matrix) used a QA-only fetch stub and are labelled as such; they are not real integration tests.
- Some FAIL instances repeat one defect; some PASS results rely on screenshots I reviewed visually (labelled in evidence).
- QA artefacts live in qa-reports/ and are picked up by the project's root \`eslint\` (5 errors in the QA scripts only); exclude or delete qa-reports/ before CI.
- The stray \`next dev\` process on port 3000 was left running (not started by QA); QA servers started on other ports were stopped.
`;
fs.writeFileSync(path.join(R, "FINAL_QA_REPORT.md"), f); console.log("FINAL_QA_REPORT.md", Math.round(f.length / 1024), "KB"); console.log({ total, pass, fail, blocked, nt, na, applicable, executed, cov, rate });
L.writeProgress("COMPLETE — all 26 phases executed; final report generated");
