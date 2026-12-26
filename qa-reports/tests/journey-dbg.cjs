const { chromium } = require("playwright-core"); const BASE = "http://localhost:3100";
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.addInitScript(() => { document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.scrollBehavior = "auto"; }); });
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.evaluate(() => localStorage.clear());
  await p.goto(BASE + "/product/apple-watch-series-4-gold-106", { waitUntil: "load" }); await p.waitForTimeout(500); await p.locator("button:has-text('কার্টে যোগ করুন')").first().click(); await p.waitForTimeout(400);
  await p.goto(BASE + "/checkout", { waitUntil: "load" }); await p.waitForTimeout(800); await p.fill("#email", "qa.user@example.test"); await p.fill("#fullName", "QA User"); await p.fill("#phone", "01712345678"); await p.fill("#addressLine", "House 12, Road 5, Dhanmondi"); for (const id of ["division", "district", "upazila"]) { await p.selectOption(`#${id}`, { index: 1 }); await p.waitForTimeout(150); }
  await p.locator("button:has-text('অর্ডার নিশ্চিত করুন')").click(); await p.waitForURL("**/checkout/success**", { timeout: 8000 });
  for (const t of [300, 1500, 3000]) { await p.waitForTimeout(t === 300 ? 300 : 1200); console.log(`+${t}ms`, p.url().replace(BASE, ""), "|", (await p.locator("main").last().innerText()).replace(/\s+/g, " ").slice(0, 110)); }
  console.log("orders in storage:", await p.evaluate(() => JSON.parse(localStorage.getItem("bajarplus-orders")).state.orders.map((o) => o.orderNumber + "/" + o.customerId).join(", ")));
  await p.goto(BASE + "/login", { waitUntil: "load" }); await p.fill("#email", "qa.user@example.test"); await p.fill("#password", "Passw0rd!x"); await p.locator("main form button[type=submit]").click(); await p.waitForURL("**/account"); await p.waitForTimeout(600);
  console.log("after login storage orders:", await p.evaluate(() => JSON.parse(localStorage.getItem("bajarplus-orders")).state.orders.map((o) => o.orderNumber + "/" + o.customerId).join(", ")));
  await p.goto(BASE + "/account/orders", { waitUntil: "load" }); await p.waitForTimeout(800); console.log("history:", (await p.locator("main").last().innerText()).replace(/\s+/g, " ").match(/BP-\d{6}-\d{4}/g));
  await b.close();
})();
