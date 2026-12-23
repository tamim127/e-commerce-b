// A07: element screenshots of every visible rating row (for pixel-diff before/after a markup change).
// usage: node a07-stars-shot.cjs <outDir> [base]
const { chromium } = require("playwright-core"); const fs = require("fs"); const path = require("path");
const out = process.argv[2]; const BASE = process.argv[3] || "http://localhost:3207";
const pages = { home: "/", cat: "/category/fashion", prod: "/product/essence-mascara-lash-princess-1", wish: "/wishlist" };
(async () => { fs.mkdirSync(out, { recursive: true }); const b = await chromium.launch({ channel: "chrome" }); let n = 0;
  for (const dpr of [1, 1.75, 3]) for (const [k, u] of Object.entries(pages)) {
    const ctx = await b.newContext({ viewport: { width: 412, height: 823 }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
    const p = await ctx.newPage(); await p.goto(BASE + u, { waitUntil: "load" }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(800);
    const els = await p.$$('[role="img"][aria-label*="রেটিং"]');
    for (let i = 0; i < Math.min(els.length, 12); i++) { await els[i].scrollIntoViewIfNeeded(); await p.waitForTimeout(50); const box = await els[i].boundingBox(); if (!box || box.width === 0) continue;
      await els[i].screenshot({ path: path.join(out, `${k}-dpr${dpr}-${i}.png`), animations: "disabled" }); fs.writeFileSync(path.join(out, `${k}-dpr${dpr}-${i}.json`), JSON.stringify({ box, label: await els[i].getAttribute("aria-label") })); n++; }
    await ctx.close(); }
  console.log("shots", n); await b.close(); })();
