const { chromium } = require("playwright-core"); const path = require("path");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  await p.goto("http://localhost:3100/category/fashion", { waitUntil: "load" }); await p.waitForTimeout(800);
  const side = await p.$("aside"); const bb = side ? await side.boundingBox() : null; console.log("aside", bb);
  if (bb) await p.screenshot({ path: path.resolve(__dirname, "../screenshots/ui-category-filter-1440.png"), clip: { x: 0, y: bb.y - 10, width: 420, height: Math.min(900, bb.height + 20) } });
  const info = await p.evaluate(() => { const ins = [...document.querySelectorAll("aside input")].map((i) => { const r = i.getBoundingClientRect(); return `${i.type}:${i.name || i.id}:${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)}`; }); const btn = [...document.querySelectorAll("aside button")].map((x) => { const r = x.getBoundingClientRect(); return `${x.textContent.trim().slice(0, 20)}:${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.width)}x${Math.round(r.height)}`; }); return { ins, btn }; }); console.log(JSON.stringify(info, null, 1));
  await b.close();
})();
