const fs = require("fs"), path = require("path"); const L = require("./lib.cjs"); const R = path.resolve(__dirname, "..");
const db = L.load(); const S = L.summary(db); const inst = Object.values(db.instances);
const byBug = {}; inst.forEach((i) => { if (i.bug && i.bug !== "-") (byBug[i.bug] ||= []).push(i); });
const PRI = { P0: ["Critical", "BLOCK"], P1: ["High", "BLOCK"], P2: ["Medium", "REVIEW"], P3: ["Low", "DEFER"], P4: ["Enhancement", "FUTURE"] };
const vpOf = (b) => { const t = (b.title + " " + (b.cause || "")); if (/812x375|landscape/.test(t)) return "812x375 (landscape)"; if (/320x568|320px/.test(t)) return "320x568"; if (/375/.test(t)) return "375x812"; if (/1440/.test(t)) return "1440x900"; if (/1024|1280/.test(t)) return "1024-1440"; return "All tested (375, 768, 1440)"; };
const STEPS = {
  "BUG-009": ["Open /login and sign in with any email and the password '        ' (8 spaces) or '123456'.", "Open /contact, fill the form, submit; watch DevTools Network (offline mode also works).", "Open /checkout with an item in the cart and place a COD order."],
  "BUG-003": ["curl -i http://localhost:3209/product/fresh-unknown-slug-123 (first request).", "Repeat the same curl."],
  "BUG-002": ["Open any page at 375x812.", "Scroll to the very bottom.", "Compare the footer copyright line with the fixed bottom tab bar."],
  "BUG-015": ["Open / at 375x812 with touch emulation.", "Swipe horizontally on the hero carousel (CDP touch events)."],
  "BUG-036": ["Start a production server with the QA fetch stub (fetch-patch.cjs) in modes fail/http500/empty/slow10.", "Open /search?q=ঘড়ি."],
  "BUG-046": ["Mock the clock to 2026-12-31T18:00:30Z (2027-01-01 00:00:30 +06).", "Open / and apply coupon BAJAR10 in /cart."],
  "BUG-055": ["Compare any product page with https://dummyjson.com/products?limit=200.", "Read USD_TO_BDT in src/services/remote/dummyjson.ts."],
  "BUG-056": ["Open / and scroll to 'গ্রাহকরা কী বলছেন'.", "Read src/components/home/testimonials.tsx and config/site.ts stats."],
  "BUG-057": ["Open /privacy-policy, /terms, /return-policy and compare with the owner's actual policies."],
  "BUG-005": ["curl http://localhost:3209/sitemap.xml and /robots.txt.", "grep -r process.env src → 0 hits."],
  "BUG-010": ["Open any page and read the footer (phone +880 9612-000000, support@example.com, social links)."],
  "BUG-031": ["Open a fresh browser profile, log in, open /account/orders."],
  "BUG-037": ["Start a fresh `next start`, request /category/fashion (17:50-18:16 BST run); later runs after ~18:20 do not reproduce."],
};
let md = `# BUG REPORT

Generated ${new Date().toISOString()}. ${Object.keys(db.bugs).length} bugs, classified per Phase 24. Evidence paths are relative to \`qa-reports/\`.
Environment for all unless stated: local production build (\`next build\` + \`next start -p 3209\`), Windows 11, Chrome 159, Playwright 1.63. "Reproduction frequency" is deterministic unless noted.

## Summary
| Priority | Decision | Count |
|---|---|---:|
${["P0", "P1", "P2", "P3", "P4"].map((p) => `| ${p} ${PRI[p][0]} | ${PRI[p][1]} | ${Object.values(db.bugs).filter((b) => b.priority === p).length} |`).join("\n")}

All bugs are currently **open** (no source fixes were authorised). Retest status is PENDING for every bug.

## Index
| ID | Priority | Title |
|---|---|---|
${Object.values(db.bugs).sort((a, b) => a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id)).map((b) => `| ${b.id} | ${b.priority} | ${b.title.replace(/\|/g, "/")} |`).join("\n")}

`;
for (const b of Object.values(db.bugs).sort((a, c) => a.id.localeCompare(c.id))) {
  const rel = [...new Set((byBug[b.id] || []).map((i) => i.base))]; const ev = [...new Set((byBug[b.id] || []).map((i) => i.evidence).filter((e) => e && e !== "-"))].slice(0, 4);
  const steps = STEPS[b.id] || [`Open ${b.url || "the affected page"}${b.url && /\*/.test(b.url) ? " (any matching route)" : ""}.`, `Perform the check described in: ${b.cause || b.impact}`];
  md += `### ${b.id} — ${b.title}

- Priority: ${b.priority} (${PRI[b.priority][0]}), release decision: ${PRI[b.priority][1]}
- Severity: ${b.severity}
- Related test ID: ${[...new Set([b.test, ...rel].filter(Boolean))].join(", ")}
- Environment: Local production build (http://localhost:3209)${/SIMULATED|stub|simulated/.test(b.cause || "") ? "; simulated upstream via QA-only fetch stub" : ""}
- Page URL: ${b.url || "-"}
- Component: ${b.component || "-"}
- File path: ${(b.component || "-").split(",")[0].trim()}
- Relevant line numbers: ${b.lines || "see component"}
- Browser: Chrome 159${/Firefox|WebKit|cross/i.test(b.title) ? " (also checked Firefox 155, WebKit 26.6)" : ""}
- Viewport: ${vpOf(b)}
- Reproduction frequency: ${b.id === "BUG-037" ? "Intermittent (not reproducible after ~18:20)" : b.id === "BUG-003" ? "Always on the first request for a given slug" : "Always (deterministic)"}
- Preconditions: ${/login|account|PII|logout/i.test(b.title + b.test) ? "Simulated signed-in customer (any credentials)" : /cart|checkout|order/i.test(b.title) ? "At least one item in the cart" : "None"}

#### Steps to reproduce

${steps.map((s, i) => `${i + 1}. ${s}`).join("\n")}

#### Expected behaviour

${b.fix ? `The page/feature should satisfy the requirement behind ${b.test}. ${b.fix.charAt(0).toUpperCase()}${b.fix.slice(1)} would bring it into line.` : "As specified."}

#### Actual behaviour

${b.cause || b.impact}

#### Business impact

${b.impact}

#### Root cause

${/hypothesis|Cause not|not isolated|unverified/i.test(b.cause || "") ? "UNVERIFIED — " : "Verified: "}${b.cause || "see actual behaviour"}

#### Evidence

${ev.length ? ev.map((e) => `- ${e}`).join("\n") : "- see Related test ID rows in TEST_RESULTS.md"}

#### Recommended solution

${b.fix || "Address as described under business impact."}

#### Retest status

PENDING

---

`;
}
fs.writeFileSync(path.join(R, "BUG_REPORT.md"), md); console.log("BUG_REPORT.md", Math.round(md.length / 1024), "KB");
L.writeTestResults(); console.log("TEST_RESULTS.md written");
