// BUG-018: scroll position before navigating away vs after Back, across browsers, viewports and listing states.
const pw = require("playwright-core"); const fs = require("fs"); const path = require("path");
const BASE = process.env.BASE || "http://localhost:3100"; const OUT = process.env.OUT || path.resolve(__dirname, "../logs/scroll-matrix.json");
const BROWSERS = { chromium: () => pw.chromium.launch({ channel: "chrome" }), firefox: () => pw.firefox.launch(), webkit: () => pw.webkit.launch() };
const VPS = { desktop: { viewport: { width: 1440, height: 900 } }, mobile: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } };
const SCEN = [
  ["home", "/", 1300, "a[href^='/product/']"],
  ["category", "/category/fashion", 900, "article a[href^='/product/']"],
  ["search", "/search?q=" + encodeURIComponent("a"), 900, "article a[href^='/product/']"],
  ["category-sorted", "/category/fashion?sort=price-asc", 900, "article a[href^='/product/']"],
  ["category-filtered", "/category/fashion?minPrice=500", 700, "article a[href^='/product/']"],
  ["category-page2", "/category/fashion?page=2", 700, "article a[href^='/product/']"],
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => { const rows = [];
 for (const [bn, launch] of Object.entries(BROWSERS)) { let browser; try { browser = await launch(); } catch (e) { rows.push({ browser: bn, error: "launch failed: " + String(e.message).slice(0, 80) }); continue; }
  for (const [vn, opt] of Object.entries(VPS)) { const ctx = await browser.newContext(opt); const p = await ctx.newPage();
   for (const [sn, url, y, sel] of SCEN) { const r = { browser: bn, viewport: vn, scenario: sn, cycles: [] };
    try { await p.goto(BASE + url, { waitUntil: "load" }); await p.waitForTimeout(1200);
     for (let cycle = 1; cycle <= 3; cycle++) { await p.evaluate((yy) => window.scrollTo({ top: yy, behavior: "instant" }), y); await p.waitForTimeout(500); const before = await p.evaluate(() => Math.round(scrollY)); const urlBefore = p.url();
      const link = p.locator(sel).filter({ visible: true }).first(); const href = await link.getAttribute("href").catch(() => null);
      await link.evaluate((el) => el.click()); await p.waitForURL("**/product/**", { timeout: 15000 }); await p.waitForTimeout(900);
      await p.goBack(); const samples = []; for (const t of [150, 400, 700, 1000, 2000]) { await sleep(t === 150 ? 150 : t === 400 ? 250 : t === 700 ? 300 : t === 1000 ? 300 : 1000); samples.push(await p.evaluate(() => Math.round(scrollY))); }
      const after = samples[samples.length - 1]; r.cycles.push({ cycle, before, after, samples, urlRestored: p.url() === urlBefore, ok: Math.abs(after - before) <= 40 && p.url() === urlBefore }); }
     // forward / back once more
     await p.goForward().catch(() => {}); await p.waitForTimeout(700); await p.goBack(); await p.waitForTimeout(1500); r.afterForwardBack = await p.evaluate(() => Math.round(scrollY));
    } catch (e) { r.error = String(e.message).slice(0, 120); }
    r.ok = !r.error && r.cycles.length === 3 && r.cycles.every((c) => c.ok); rows.push(r); console.log(bn.padEnd(8), vn.padEnd(8), sn.padEnd(18), r.error ? "ERROR " + r.error : r.cycles.map((c) => `${c.before}->${c.after}${c.ok ? "" : "!"}`).join(" "), "fwd/back", r.afterForwardBack); }
   await ctx.close(); } await browser.close(); }
 fs.writeFileSync(OUT, JSON.stringify(rows, null, 1)); const ok = rows.filter((r) => r.ok).length; console.log(`\n${ok}/${rows.filter((r) => !r.error || r.cycles).length} scenario rows restored scroll within 40px on all 3 cycles`); })();
