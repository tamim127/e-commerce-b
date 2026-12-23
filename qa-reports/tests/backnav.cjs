const { chromium } = require("playwright-core"); const BASE = "http://localhost:3100";
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 120))); p.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text().slice(0, 120)); });
  const state = async (l) => { await p.waitForTimeout(1200); console.log(l.padEnd(24), new URL(p.url()).pathname.padEnd(34), "| nav:", await p.locator("header nav[aria-label='প্রধান নেভিগেশন']").count(), "| header:", await p.locator("header").count(), "| h1:", (await p.locator("h1:not(.sr-only)").first().innerText().catch(() => "-")).slice(0, 18), "| desktopNavVisible:", await p.locator("header nav[aria-label='প্রধান নেভিগেশন']").first().isVisible().catch(() => false), "| title:", (await p.title()).slice(0, 26)); };
  await p.goto(BASE + "/", { waitUntil: "load" }); await state("home");
  await p.locator("header nav[aria-label='প্রধান নেভিগেশন'] a[href='/category/beauty']").click(); await p.waitForURL("**/category/beauty"); await state("category (client nav)");
  await p.locator("main article :is(h2,h3) a").first().evaluate((el) => el.click()); await p.waitForURL("**/product/**"); await state("product (client nav)");
  await p.goBack(); await p.waitForURL("**/category/beauty"); await state("back to category");
  await p.goBack(); await p.waitForURL((u) => u.pathname === "/"); await state("back to home");
  await p.goForward(); await state("forward"); console.log("errors:", errs.slice(0, 4)); await b.close();
})();
