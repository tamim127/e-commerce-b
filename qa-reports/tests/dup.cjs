const { chromium } = require("playwright-core"); const BASE = "http://localhost:3100";
const prep = async (p) => { await p.goto(BASE + "/product/essence-mascara-lash-princess-1", { waitUntil: "load" }); await p.waitForTimeout(400); await p.locator("button:has-text('কার্টে যোগ করুন')").first().click(); await p.waitForTimeout(300); await p.goto(BASE + "/checkout", { waitUntil: "load" }); await p.waitForTimeout(800); await p.fill("#email", "qa.user@example.test"); await p.fill("#fullName", "QA User"); await p.fill("#phone", "01712345678"); await p.fill("#addressLine", "House 12, Road 5, Dhanmondi"); for (const id of ["division", "district", "upazila"]) { await p.selectOption(`#${id}`, { index: 1 }); await p.waitForTimeout(150); } };
const orders = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("bajarplus-orders") || '{"state":{"orders":[]}}').state.orders.map((o) => o.orderNumber));
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const mode of ["single", "dblclick", "5-rapid-clicks", "enter-key-x3"]) {
    const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); await p.goto(BASE + "/", { waitUntil: "load" }); await p.evaluate(() => localStorage.clear()); await prep(p);
    const btn = p.locator("button:has-text('অর্ডার নিশ্চিত করুন')");
    if (mode === "single") await btn.click(); else if (mode === "dblclick") await btn.dblclick(); else if (mode === "5-rapid-clicks") { for (let i = 0; i < 5; i++) await btn.click({ noWaitAfter: true, timeout: 1500 }).catch(() => {}); } else { await p.locator("#fullName").focus(); for (let i = 0; i < 3; i++) await p.keyboard.press("Enter"); }
    await p.waitForTimeout(3000); const o = await orders(p); console.log(mode.padEnd(16), "orders created:", o.length, JSON.stringify(o), "| url:", p.url().replace(BASE, "")); await ctx.close();
  }
  await b.close();
})();
