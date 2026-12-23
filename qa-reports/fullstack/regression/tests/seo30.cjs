const { chromium } = require("playwright-core"); const BASE = "http://localhost:3209"; const fs = require("fs"), path = require("path");
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); const rows = [];
  await p.addInitScript(() => { document.addEventListener("DOMContentLoaded", () => { document.documentElement.style.scrollBehavior = "auto"; }); }); const snap = async (label) => { await p.waitForTimeout(900); rows.push({ label, url: new URL(p.url()).pathname, title: await p.title(), desc: await p.evaluate(() => document.querySelector("meta[name=description]")?.content?.slice(0, 40) || null), ogTitle: await p.evaluate(() => document.querySelector("meta[property='og:title']")?.content?.slice(0, 30) || null), h1: await p.evaluate(() => (document.querySelector("h1:not(.sr-only)") || document.querySelector("h1"))?.textContent?.slice(0, 24) || null) }); };
  await p.goto(BASE + "/", { waitUntil: "load" }); await snap("home");
  await p.locator("header nav[aria-label='প্রধান নেভিগেশন'] a[href='/category/beauty']").click(); await p.waitForURL("**/category/beauty"); await snap("client-nav category");
  await p.locator("main article :is(h2,h3) a, main article h2 a").first().evaluate((el) => el.click()); await p.waitForURL("**/product/**"); await snap("client-nav product");
  await p.goBack(); await p.waitForURL("**/category/beauty"); await snap("back to category");
  await p.locator("header nav[aria-label='প্রধান নেভিগেশন'] a[href='/category/electronics']").locator('visible=true').first().click(); await p.waitForURL("**/category/electronics"); await snap("client-nav electronics");
  await p.locator("footer a[href='/about']").click(); await p.waitForURL("**/about"); await snap("client-nav about");
  await b.close(); fs.writeFileSync(path.resolve(__dirname, "../logs/seo30.json"), JSON.stringify(rows, null, 1)); rows.forEach((r) => console.log(r.label.padEnd(22), r.url.slice(0, 26).padEnd(26), "|", r.title.slice(0, 38).padEnd(38), "|h1:", r.h1, "|og:", r.ogTitle));
})();
