const { chromium } = require("playwright-core"); const fs = require("fs"), path = require("path");
const BASE = "http://localhost:3000"; // existing dev server (not started by QA)
const routes = ["/", "/categories", "/category/fashion", "/category/electronics", "/product/essence-mascara-lash-princess-1", "/product/rolex-cellini-date-black-dial-95", "/search?q=" + encodeURIComponent("ঘড়ি"), "/cart", "/checkout", "/wishlist", "/login", "/register", "/forgot-password", "/contact", "/track-order", "/account", "/about"];
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const out = [];
  for (const [vn, w, h] of [["375x812", 375, 812], ["1440x900", 1440, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    for (const r of routes) {
      const p = await ctx.newPage(); const msgs = [], errs = [];
      p.on("console", (m) => { if (["error", "warning"].includes(m.type())) msgs.push(m.type() + ": " + m.text().replace(/\s+/g, " ").slice(0, 260)); });
      p.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
      try { await p.goto(BASE + r, { waitUntil: "load", timeout: 90000 }); await p.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(1200); } catch (e) { errs.push("NAV " + e.message.slice(0, 100)); }
      out.push({ vp: vn, route: r, msgs, errs }); await p.close();
    }
    await ctx.close();
  }
  await b.close(); fs.writeFileSync(path.resolve(__dirname, "../logs/devcheck.json"), JSON.stringify(out, null, 1));
  const bad = out.filter((x) => x.msgs.length || x.errs.length); console.log("dev loads", out.length, "with messages", bad.length);
  const uniq = new Set(); bad.forEach((x) => [...x.msgs, ...x.errs].forEach((m) => uniq.add(m.slice(0, 200)))); [...uniq].slice(0, 12).forEach((m) => console.log(" -", m));
})();
