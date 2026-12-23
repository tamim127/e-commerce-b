const { chromium } = require("playwright-core"); const path = require("path");
const BASE = "http://localhost:3100";
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const o = {};
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(600);
  await p.hover("header nav[aria-label='প্রধান নেভিগেশন'] a[href='/category/electronics']"); await p.waitForTimeout(500); const open1 = !!(await p.$("#mega-panel"));
  await p.mouse.move(700, 880); await p.waitForTimeout(800); o.megaLeave = { open1, closedAfterLeavingToBody: !(await p.$("#mega-panel")) };
  // active state compare
  await p.goto(BASE + "/category/fashion", { waitUntil: "load" }); await p.waitForTimeout(500); await p.mouse.move(5, 880);
  o.activeStyle = await p.evaluate(() => [...document.querySelectorAll("header nav[aria-label='প্রধান নেভিগেশন'] li a")].slice(0, 4).map((a) => ({ h: a.getAttribute("href"), color: getComputedStyle(a).color, bg: getComputedStyle(a).backgroundColor, cur: a.getAttribute("aria-current") })));
  // scroll restoration retest on home and category
  for (const [name, url, sel] of [["home", "/", "main a[href^='/product/']:visible"], ["category", "/category/fashion", "main article a[href^='/product/']:visible"]]) {
    await p.goto(BASE + url, { waitUntil: "load" }); await p.waitForTimeout(800); await p.evaluate(() => { document.documentElement.style.scrollBehavior = "auto"; scrollTo(0, 1400); }); await p.waitForTimeout(400); const y0 = await p.evaluate(() => scrollY);
    await p.locator(sel).nth(3).click(); await p.waitForURL("**/product/**"); await p.waitForTimeout(800); await p.goBack(); const ys = []; for (const t of [300, 900, 2500]) { await p.waitForTimeout(t === 300 ? 300 : t - (t === 900 ? 300 : 900)); ys.push(await p.evaluate(() => Math.round(scrollY))); } o["restore_" + name] = { y0, afterBack: ys };
  }
  // 404 visuals
  await p.goto(BASE + "/no-such-page", { waitUntil: "load" }); await p.waitForTimeout(500); await p.screenshot({ path: path.resolve(__dirname, "../screenshots/nav-404-1440.png") });
  o.nf = await p.evaluate(() => ({ header: !!document.querySelector("header"), footer: !!document.querySelector("footer"), search: !!document.querySelector("input[type=search]") }));
  // canonical / duplicate for /category/Fashion
  await p.goto(BASE + "/category/Fashion", { waitUntil: "load" }); o.upperCat = await p.evaluate(() => ({ h1: document.querySelector("h1:not(.sr-only)")?.textContent || document.querySelector("h1")?.textContent, canonical: document.querySelector("link[rel=canonical]")?.href || null, title: document.title }));
  // mailto/tel hrefs
  await p.goto(BASE + "/contact", { waitUntil: "load" }); o.contactLinks = await p.evaluate(() => [...document.querySelectorAll("a[href^='mailto:'],a[href^='tel:']")].map((a) => a.getAttribute("href") + " in " + (a.closest("footer") ? "footer" : "main")));
  await p.goto(BASE + "/", { waitUntil: "load" }); o.homeContactLinks = await p.evaluate(() => [...document.querySelectorAll("a[href^='mailto:'],a[href^='tel:']")].map((a) => a.getAttribute("href")));
  await p.goto(BASE + "/", { waitUntil: "load" }); o.footerPhoneIsLink = await p.evaluate(() => { const f = document.querySelector("footer"); return { telLinks: f.querySelectorAll("a[href^='tel:']").length, mailLinks: f.querySelectorAll("a[href^='mailto:']").length }; });
  // search page input
  await p.goto(BASE + "/search?q=" + encodeURIComponent("ঘড়ি"), { waitUntil: "load" }); await p.waitForTimeout(600); o.searchUi = await p.evaluate(() => ({ headerInput: document.querySelector("header input[type=search]")?.value, h1: document.querySelector("h1:not(.sr-only)")?.textContent?.slice(0, 60), inMain: [...document.querySelectorAll("main input[type=search],main input[name=q]")].map((i) => i.value) }));
  await b.close(); console.log(JSON.stringify(o, null, 1));
})();
