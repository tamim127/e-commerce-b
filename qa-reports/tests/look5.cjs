const { chromium } = require("playwright-core"); const path = require("path");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  // lightbox size vs inline image (desktop)
  let ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); let p = await ctx.newPage();
  await p.goto("http://localhost:3100/product/essence-mascara-lash-princess-1", { waitUntil: "load" }); await p.waitForTimeout(700);
  const inline = await p.evaluate(() => { const i = document.querySelector("button[aria-label*='বড় করে দেখুন'] img"); const r = i.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; });
  await p.locator("button[aria-label*='বড় করে দেখুন']").first().click(); await p.waitForTimeout(700);
  const dlg = await p.evaluate(() => { const d = document.querySelector("[role=dialog]"); const r = d.getBoundingClientRect(); const i = d.querySelector("img"); const ir = i && i.getBoundingClientRect(); return { dlg: [Math.round(r.width), Math.round(r.height)], img: ir && [Math.round(ir.width), Math.round(ir.height)], cls: String(d.className).slice(0, 120) }; });
  console.log("inline image", inline, "lightbox", JSON.stringify(dlg)); await p.screenshot({ path: path.resolve(__dirname, "../screenshots/resp-lightbox-1440.png") });
  await ctx.close();
  // swipe: read the visible slide counter text before/after
  ctx = await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }); p = await ctx.newPage();
  await p.goto("http://localhost:3100/", { waitUntil: "load" }); await p.waitForTimeout(1000);
  const pause = p.locator("button[aria-label='স্লাইড থামান']"); if (await pause.count()) await pause.click(); await p.waitForTimeout(300);
  const state = () => p.evaluate(() => { const slides = [...document.querySelectorAll("[aria-roledescription='slide']")]; return slides.map((s, i) => `${i}:${s.hasAttribute("inert") ? "inert" : "ACTIVE"}`).join(" ") + " | " + (document.querySelector("[aria-live]")?.textContent || "").trim().slice(0, 40); });
  console.log("before", await state());
  const cdp = await ctx.newCDPSession(p);
  const swipe = async (x0, x1, y = 380) => { await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y }] }); for (let i = 1; i <= 10; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + ((x1 - x0) * i) / 10, y }] }); await p.waitForTimeout(16); } await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(1000); };
  await swipe(320, 40); console.log("after swipe left ", await state());
  await swipe(320, 40); console.log("after swipe left2", await state());
  await swipe(40, 320); console.log("after swipe right", await state());
  await ctx.close(); await b.close();
})();
