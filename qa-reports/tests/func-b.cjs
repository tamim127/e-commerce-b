const { chromium } = require("playwright-core"); const fs = require("fs"), path = require("path"); const BASE = "http://localhost:3100"; const out = {};
const num = (s) => +String(s).replace(/[^০-৯0-9]/g, "").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d)) || 0;
const prices = (p) => p.evaluate(() => [...document.querySelectorAll("main article")].filter((a) => a.getBoundingClientRect().width > 0 && !a.closest("[aria-label*='সম্প্রতি']")).map((a) => { const m = a.innerText.match(/৳\s*([০-৯,]+)/); return m ? m[1] : null; }));
const toN = (s) => +s.replace(/,/g, "").replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d));
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); let ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  // Tabs
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(800);
  const tabs = p.locator("[role=tab]"); out.tabs = []; const nT = await tabs.count();
  const names = async () => (await p.locator("[role=tabpanel]:visible article h3, [role=tabpanel]:visible article a").allInnerTexts()).slice(0, 4).join("|");
  for (let i = 0; i < nT; i++) { await tabs.nth(i).click(); await p.waitForTimeout(400); out.tabs.push({ tab: (await tabs.nth(i).innerText()).trim(), selected: await tabs.nth(i).getAttribute("aria-selected"), panelVisible: await p.locator("[role=tabpanel]:visible").count(), first: (await names()).slice(0, 60), cards: await p.locator("[role=tabpanel]:visible article").count() }); }
  await tabs.nth(0).focus(); await p.keyboard.press("ArrowRight"); await p.waitForTimeout(300); const afterArrow = await p.evaluate(() => [...document.querySelectorAll("[role=tab]")].map((t) => t.getAttribute("aria-selected") + ":" + (document.activeElement === t))); out.tabKeys = afterArrow;
  // Carousel
  const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const q = await ctx2.newPage(); await q.goto(BASE + "/", { waitUntil: "load" }); await q.waitForTimeout(900);
  const active = () => q.evaluate(() => [...document.querySelectorAll("[aria-roledescription='slide']")].findIndex((s) => !s.hasAttribute("inert")));
  const car = {}; car.start = await active(); await q.locator("button[aria-label='পরের স্লাইড']").click(); await q.waitForTimeout(900); car.afterNext = await active(); await q.locator("button[aria-label='আগের স্লাইড']").click(); await q.waitForTimeout(900); car.afterPrev = await active();
  await q.locator("button[aria-label='আগের স্লাইড']").click(); await q.waitForTimeout(900); car.wrapPrev = await active(); await q.locator("button[aria-label='পরের স্লাইড']").click(); await q.waitForTimeout(900); car.wrapNext = await active();
  await q.locator("button[aria-label*='স্লাইড ৩']").click(); await q.waitForTimeout(900); car.dot3 = await active();
  await q.locator("button[aria-label='স্লাইড থামান']").click(); await q.waitForTimeout(300); car.pauseLabel = await q.locator("button[aria-label*='স্লাইড চালু'],button[aria-label*='চালান'],button[aria-label*='শুরু']").count(); const pausedAt = await active(); await q.waitForTimeout(7500); car.heldWhilePaused = (await active()) === pausedAt;
  await q.reload({ waitUntil: "load" }); await q.waitForTimeout(500); const a0 = await active(); await q.mouse.move(5, 5); await q.waitForTimeout(8000); car.autoAdvanced = (await active()) !== a0;
  const a1 = await active(); await q.mouse.move(700, 450); await q.waitForTimeout(8000); car.pausedOnHover = (await active()) === a1;
  car.inertOthers = await q.evaluate(() => [...document.querySelectorAll("[aria-roledescription='slide']")].filter((s) => s.hasAttribute("inert") && s.getAttribute("aria-hidden") === "true").length); out.carousel = car; await ctx2.close();
  // Sorting (category fashion): check each option via URL
  const ctx3 = await b.newContext({ viewport: { width: 1440, height: 900 } }); const s = await ctx3.newPage(); out.sort = {};
  for (const opt of ["relevance", "popular", "newest", "rating", "price-asc", "price-desc"]) { await s.goto(BASE + "/category/fashion?sort=" + opt, { waitUntil: "load" }); await s.waitForTimeout(500); const sel = await s.inputValue("select").catch(() => null); const all = []; for (let pg = 1; pg <= 4; pg++) { await s.goto(BASE + `/category/fashion?sort=${opt}&page=${pg}`, { waitUntil: "load" }); await s.waitForTimeout(300); const pr = (await prices(s)).filter(Boolean).map(toN); if (!pr.length) break; all.push(...pr); } const asc = all.every((v, i) => i === 0 || v >= all[i - 1]), desc = all.every((v, i) => i === 0 || v <= all[i - 1]); out.sort[opt] = { selectValue: sel, items: all.length, ascending: asc, descending: desc, first5: all.slice(0, 5) }; }
  // select interaction updates URL + list
  await s.goto(BASE + "/category/fashion", { waitUntil: "load" }); await s.waitForTimeout(500); await s.selectOption("select", "price-asc"); await s.waitForTimeout(900); out.sortUi = { url: s.url().replace(BASE, ""), selected: await s.inputValue("select") };
  // Pagination
  await s.goto(BASE + "/category/fashion", { waitUntil: "load" }); await s.waitForTimeout(600); out.pager = await s.evaluate(() => { const navs = [...document.querySelectorAll("nav")].map((n) => ({ label: n.getAttribute("aria-label"), links: [...n.querySelectorAll("a,button")].map((x) => (x.getAttribute("aria-label") || x.textContent).trim() + (x.getAttribute("aria-current") ? "*" : "") + (x.disabled || x.getAttribute("aria-disabled") ? "(dis)" : "")).slice(0, 14) })); return navs.filter((n) => n.label && /পৃষ্ঠা|page/i.test(n.label)); });
  const p1 = (await prices(s)).join(","); const next = s.locator("nav[aria-label*='পৃষ্ঠা'] a:has-text('পরের'), nav[aria-label*='পৃষ্ঠা'] a[aria-label*='পরের']").first(); if (await next.count()) { await next.click(); await s.waitForTimeout(900); out.pagerNext = { url: s.url().replace(BASE, ""), changed: (await prices(s)).join(",") !== p1, scrollY: await s.evaluate(() => scrollY) }; }
  await s.goto(BASE + "/category/fashion?page=99", { waitUntil: "load" }); await s.waitForTimeout(500); out.pageOut = { cards: await s.locator("main article").count(), text: (await s.locator("main").innerText()).slice(0, 80) };
  await s.goto(BASE + "/category/fashion?page=abc", { waitUntil: "load" }); await s.waitForTimeout(500); out.pageBad = { cards: await s.locator("main article").count() };
  await s.goto(BASE + "/category/fashion?page=0", { waitUntil: "load" }); await s.waitForTimeout(500); out.pageZero = { cards: await s.locator("main article").count() };
  fs.writeFileSync(path.resolve(__dirname, "../logs/func-b.json"), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 4500));
  await b.close();
})();
