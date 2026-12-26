const { chromium } = require("playwright-core"); const fs = require("fs"), path = require("path"); const BASE = "http://localhost:3209"; const out = {};
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const [n, u] of [["home", "/"], ["category", "/category/fashion"], ["product", "/product/essence-mascara-lash-princess-1"], ["cart", "/cart"], ["checkout", "/checkout"]]) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const res = []; const fails = []; const redirects = [];
    p.on("response", async (r) => { try { const h = r.headers(); const len = +(h["content-length"] || 0); res.push({ u: r.url().replace(BASE, "").slice(0, 70), s: r.status(), len, t: r.request().resourceType(), from: r.fromServiceWorker() }); if ([301, 302, 307, 308].includes(r.status())) redirects.push(r.url().slice(0, 60)); } catch {} });
    p.on("requestfailed", (r) => fails.push(r.url().slice(0, 70) + " " + (r.failure()?.errorText || "")));
    await p.addInitScript(() => { window.__lt = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: true }); } catch {} });
    await p.goto(BASE + u, { waitUntil: "load" }); await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 40)); } }); await p.waitForTimeout(1500);
    const nav = await p.evaluate(() => performance.getEntriesByType("resource").map((e) => ({ n: e.name.split("/").slice(-2).join("/").slice(0, 60), dur: Math.round(e.duration), size: e.transferSize, stalled: Math.round(e.requestStart - e.fetchStart) })).sort((a, b) => b.size - a.size));
    out[n] = { requests: res.length, bad: res.filter((r) => r.s >= 400).map((r) => r.s + " " + r.u), failed: fails, redirects, top5: nav.slice(0, 5).map((e) => `${e.n} ${Math.round(e.size / 1024)}KB`), over200KB: nav.filter((e) => e.size > 200 * 1024).length, slowest: nav.sort((a, b) => b.dur - a.dur).slice(0, 2).map((e) => `${e.n} ${e.dur}ms`), longTasks: await p.evaluate(() => window.__lt), thirdParty: [...new Set(res.filter((r) => /^https?:/.test(r.u)).map((r) => r.u.split("/")[2]))] };
    await ctx.close(); console.log(n, JSON.stringify(out[n]).slice(0, 420));
  }
  await b.close(); fs.writeFileSync(path.resolve(__dirname, "../logs/dev-net.json"), JSON.stringify(out, null, 1));
})();
