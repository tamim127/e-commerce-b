const { chromium } = require("playwright-core");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }); const p = await ctx.newPage();
  await p.goto("http://localhost:3100/", { waitUntil: "load" }); await p.waitForTimeout(1000);
  await p.locator("button[aria-label='স্লাইড থামান']").click().catch(() => {});
  const ta = await p.evaluate(() => getComputedStyle(document.querySelector("[aria-roledescription='carousel'], section[aria-label='প্রধান অফার']")).touchAction);
  await p.evaluate(() => { window.__ev = []; const el = document.querySelector("section[aria-label='প্রধান অফার']") || document.querySelector("[aria-label='প্রধান অফার']"); ["pointerdown", "pointermove", "pointerup", "pointercancel", "touchstart", "touchend"].forEach((t) => el.addEventListener(t, (e) => window.__ev.push(t + (e.clientX !== undefined ? ":" + Math.round(e.clientX) : "")), true)); });
  const cdp = await ctx.newCDPSession(p);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 320, y: 380 }] });
  for (let i = 1; i <= 10; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 320 - 28 * i, y: 380 }] }); await p.waitForTimeout(16); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await p.waitForTimeout(600);
  const ev = await p.evaluate(() => window.__ev); console.log("touch-action:", ta); console.log("events:", ev.filter((e, i, a) => i === 0 || e.split(":")[0] !== a[i - 1].split(":")[0]).join(" > "));
  await b.close();
})();
