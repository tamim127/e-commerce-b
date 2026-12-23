// Launch Chrome the way Lighthouse does (headless=new, fresh profile) and watch layout shifts through CDP.
const { chromium } = require("playwright-core");
(async () => { let hits = 0;
 for (let i = 0; i < 20; i++) { const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--headless=new", "--no-sandbox", "--disable-extensions"], headless: false });
  const ctx = await b.newContext({ viewport: { width: 1350, height: 940 }, deviceScaleFactor: 1 }); const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  await p.addInitScript(() => { window.__sh = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__sh.push({ v: +e.value.toFixed(3), t: Math.round(e.startTime), src: e.sources.map((s) => (s.node ? s.node.tagName + "#" + (s.node.id || "") + "." + (s.node.className + "").slice(0, 40) : "?") + " y" + (s.previousRect.y | 0) + "h" + (s.previousRect.height | 0) + "->y" + (s.currentRect.y | 0) + "h" + (s.currentRect.height | 0)) }); }).observe({ type: "layout-shift", buffered: true }); });
  await p.goto("http://localhost:3100/", { waitUntil: "load" }); await p.waitForTimeout(7000); const sh = await p.evaluate(() => window.__sh); const tot = sh.reduce((n, x) => n + x.v, 0); console.log("run", i, "CLS", tot.toFixed(3)); if (tot > 0.1) { hits++; console.log(JSON.stringify(sh).slice(0, 1000)); } await b.close(); if (hits >= 3) break; }
 console.log("hits", hits); })();
