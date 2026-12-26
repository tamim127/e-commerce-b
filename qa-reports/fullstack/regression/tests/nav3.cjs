const { chromium } = require("playwright-core"); const fs = require("fs"), path = require("path"); const BASE = "http://localhost:3209"; const o = {};
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  let ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); let p = await ctx.newPage();
  await p.goto(BASE + "/about", { waitUntil: "load" }); await p.locator("header a[aria-label*='হোমপেজ']").click(); await p.waitForURL(BASE + "/"); o.logoDesktop = p.url().replace(BASE, "");
  await ctx.close(); ctx = await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }); p = await ctx.newPage();
  await p.goto(BASE + "/product/essence-mascara-lash-princess-1", { waitUntil: "load" }); await p.locator("header a[aria-label*='হোমপেজ']").click(); await p.waitForURL(BASE + "/"); o.logoMobile = p.url().replace(BASE, "");
  o.tab = {}; for (const [path_, label] of [["/", "হোম"], ["/categories", "ক্যাটাগরি"], ["/wishlist", "উইশলিস্ট"], ["/cart", "কার্ট"], ["/login", "লগইন"]]) { await p.goto(BASE + path_, { waitUntil: "load" }); await p.waitForTimeout(500); o.tab[path_] = await p.evaluate(() => [...document.querySelectorAll("nav[aria-label='মোবাইল নেভিগেশন'] a")].filter((a) => a.getAttribute("aria-current")).map((a) => a.getAttribute("href"))); }
  await p.goto(BASE + "/", { waitUntil: "load" }); for (const l of ["/categories", "/cart", "/wishlist", "/login"]) { await p.locator(`nav[aria-label='মোবাইল নেভিগেশন'] a[href='${l}']`).click(); await p.waitForURL(BASE + l); o["tabnav" + l] = true; }
  // category nav on categories page
  await p.goto(BASE + "/categories", { waitUntil: "load" }); o.categoriesLinks = await p.evaluate(() => [...document.querySelectorAll("main a[href^='/category/']")].length);
  await b.close(); fs.writeFileSync(path.resolve(__dirname, "../logs/nav3.json"), JSON.stringify(o, null, 1)); console.log(JSON.stringify(o));
})();
