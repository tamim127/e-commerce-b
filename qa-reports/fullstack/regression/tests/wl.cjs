const { chromium } = require("playwright-core"); const BASE = "http://localhost:3209";
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto(BASE + "/category/fashion", { waitUntil: "load" }); await p.waitForTimeout(900);
  const heart = p.locator("main article button[aria-label*='উইশলিস্ট']").first();
  console.log("before:", await heart.getAttribute("aria-label"), await heart.getAttribute("aria-pressed"));
  await heart.click(); await p.waitForTimeout(600);
  console.log("after:", await heart.getAttribute("aria-label"), await heart.getAttribute("aria-pressed"));
  console.log("storage:", await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])))).then((s) => s.slice(0, 300)));
  console.log("header label:", await p.locator("header a[aria-label^='উইশলিস্ট']").first().getAttribute("aria-label"));
  await p.goto(BASE + "/wishlist", { waitUntil: "load" }); await p.waitForTimeout(1500);
  console.log("wishlist page text:", (await p.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 200));
  console.log("articles:", await p.locator("main article").count(), "buttons:", await p.locator("main button").allInnerTexts());
  await p.screenshot({ path: "../screenshots/func-wishlist-1440.png" });
  await b.close();
})();
