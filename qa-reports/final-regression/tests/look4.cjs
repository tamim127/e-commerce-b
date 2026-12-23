const { chromium } = require("playwright-core");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const w of [1440, 1280, 1024]) {
    const p = await (await b.newContext({ viewport: { width: w, height: 900 } })).newPage();
    await p.goto("http://localhost:3100/category/fashion", { waitUntil: "load" }); await p.waitForTimeout(700);
    const r = await p.evaluate(() => [...document.querySelectorAll("input")].filter((i) => i.placeholder && i.getBoundingClientRect().width > 0).map((i) => { const cs = getComputedStyle(i); const s = document.createElement("span"); s.style.cssText = `position:absolute;visibility:hidden;white-space:pre;font:${cs.font};letter-spacing:${cs.letterSpacing}`; s.textContent = i.placeholder; document.body.appendChild(s); const tw = s.getBoundingClientRect().width; s.remove(); const avail = i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); return { ph: i.placeholder, textW: Math.round(tw), avail: Math.round(avail), clipped: tw > avail + 1 }; }));
    console.log(w, JSON.stringify(r));
  }
  await b.close();
})();
