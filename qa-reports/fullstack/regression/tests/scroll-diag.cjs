const { chromium } = require("playwright-core"); const BASE = "http://localhost:3209";
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  for (const [name, url, pick] of [["home", "/", "main a[href^='/product/']:visible"], ["category", "/category/fashion", "main article h2 a"]]) {
    await p.goto(BASE + url, { waitUntil: "load" }); await p.waitForTimeout(1200); await p.evaluate(() => scrollTo(0, 1300)); await p.waitForTimeout(500); const y0 = await p.evaluate(() => scrollY);
    const info0 = await p.evaluate(() => ({ sr: history.scrollRestoration, h: document.documentElement.scrollHeight }));
    await p.locator(pick).nth(3).evaluate((el) => el.click()); await p.waitForURL("**/product/**"); await p.waitForTimeout(900);
    const hidden = await p.evaluate(() => [...document.querySelectorAll("main")].map((m) => ({ visible: m.getBoundingClientRect().height > 0, hiddenAttr: m.closest("[hidden]") !== null, display: getComputedStyle(m).display, ariaHidden: m.closest("[aria-hidden=true]") !== null, inert: m.closest("[inert]") !== null })));
    await p.goBack(); const ys = []; for (const t of [100, 400, 1000, 2500]) { await p.waitForTimeout(t === 100 ? 100 : t === 400 ? 300 : t === 1000 ? 600 : 1500); ys.push(await p.evaluate(() => Math.round(scrollY))); }
    console.log(name, "before", y0, "sr", info0.sr, "height", info0.h, "| mains while on product:", JSON.stringify(hidden), "| after back:", ys.join(","), "height after", await p.evaluate(() => document.documentElement.scrollHeight));
  }
  await b.close();
})();
