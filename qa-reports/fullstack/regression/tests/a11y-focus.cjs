const { chromium } = require("playwright-core"); const BASE = "http://localhost:3209";
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await p.goto(BASE + "/product/amazon-echo-plus-99", { waitUntil: "load" }); await p.waitForTimeout(800); await p.locator("button[aria-label*='বড় করে দেখুন']").first().click(); await p.waitForTimeout(600);
  const trail = []; for (let i = 0; i < 14; i++) { await p.keyboard.press("Tab"); trail.push(await p.evaluate(() => { const e = document.activeElement; const inDlg = !!e.closest("[role=dialog]"); const inPage = !!e.closest("header,main,footer,nav") && !inDlg; return inDlg ? "dialog" : inPage ? "PAGE:" + (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 12) : e === document.body ? "body" : "guard:" + e.tagName; })); }
  console.log(trail.join(" | ")); console.log("page elements focused while open:", trail.filter((t) => t.startsWith("PAGE")).length);
  const mod = await p.evaluate(() => ({ ariaModal: document.querySelector("[role=dialog]")?.getAttribute("aria-modal"), outsideInert: [...document.querySelectorAll("body > *")].filter((e) => !e.contains(document.querySelector("[role=dialog]"))).map((e) => e.tagName + ":" + (e.hasAttribute("inert") ? "inert" : e.getAttribute("aria-hidden") === "true" ? "aria-hidden" : "active")).slice(0, 6) })); console.log(JSON.stringify(mod)); await b.close();
})();
