const { chromium } = require("playwright-core");
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const msgs = []; p.on("console", (m) => { if (/Content Security|Refused|violat/i.test(m.text())) msgs.push(m.text().slice(0, 260)); });
  await p.addInitScript(() => document.addEventListener("securitypolicyviolation", (e) => (window.__v = (window.__v || []).concat(e.violatedDirective + " " + e.blockedURI + " " + (e.sample || "").slice(0, 60)))));
  for (const u of ["/", "/category/fashion", "/product/essence-mascara-lash-princess-1", "/cart", "/checkout", "/login", "/contact", "/search?q=a"]) { await p.goto("http://localhost:3209" + u, { waitUntil: "load" }); await p.waitForTimeout(1500); const v = await p.evaluate(() => window.__v || []); console.log(u, v.length ? v.join(" || ") : "no violations"); }
  console.log(msgs.slice(0, 4).join("\n")); await b.close();
})();
