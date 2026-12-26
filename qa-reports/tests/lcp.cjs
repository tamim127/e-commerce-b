const { chromium } = require("playwright-core");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const u of ["/", "/category/fashion"]) { const ctx = await b.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: 1.75, isMobile: true, hasTouch: true }); const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
    await p.addInitScript(() => { window.__lcp = null; new PerformanceObserver((l) => { const e = l.getEntries().pop(); window.__lcp = { t: Math.round(e.startTime), tag: e.element?.tagName, src: (e.url || "").slice(-70), cls: (e.element?.className || "").toString().slice(0, 50), size: e.size }; }).observe({ type: "largest-contentful-paint", buffered: true }); });
    await p.goto("http://localhost:3100" + u, { waitUntil: "load" }); await p.waitForTimeout(2500); console.log(u, JSON.stringify(await p.evaluate(() => window.__lcp))); await ctx.close(); }
  await b.close();
})();
