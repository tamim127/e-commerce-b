const { chromium } = require("playwright-core"); const path = require("path");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  for (const u of ["/", "/about", "/category/fashion"]) {
    await p.goto("http://localhost:3209" + u, { waitUntil: "load" }); await p.waitForTimeout(700);
    await p.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; scrollTo(0, document.documentElement.scrollHeight); }); await p.waitForTimeout(500);
    const r = await p.evaluate(() => { const bar = document.querySelector('nav[aria-label="মোবাইল নেভিগেশন"]'); const copy = [...document.querySelectorAll("footer p")].find((x) => x.textContent.includes("©")); const ftr = document.querySelector("footer"); return { barTop: bar && Math.round(bar.getBoundingClientRect().top), copyBottom: copy && Math.round(copy.getBoundingClientRect().bottom), footerBottom: Math.round(ftr.getBoundingClientRect().bottom), vh: innerHeight }; });
    console.log(u, JSON.stringify(r), r.copyBottom > r.barTop ? "=> COPYRIGHT HIDDEN BEHIND TAB BAR" : "ok");
    if (u === "/") await p.screenshot({ path: path.resolve(__dirname, "../screenshots/ui-home-bottom-375.png") });
  }
  await b.close();
})();
