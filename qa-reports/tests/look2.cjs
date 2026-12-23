const { chromium } = require("playwright-core"); const path = require("path");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 }); const p = await ctx.newPage();
  for (const u of ["/account", "/search?q=" + encodeURIComponent("ঘড়ি")]) {
    await p.goto("http://localhost:3100" + u, { waitUntil: "load" }); await p.waitForTimeout(900);
    const r = await p.evaluate(() => { const out = []; const els = [...document.querySelectorAll("a[href],button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !e.closest("[inert]"); }); for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) { const a = els[i], b = els[j]; if (a.contains(b) || b.contains(a)) continue; const A = a.getBoundingClientRect(), B = b.getBoundingClientRect(); const ix = Math.min(A.right, B.right) - Math.max(A.left, B.left), iy = Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top); if (ix > 6 && iy > 6) out.push(`${a.tagName}[${(a.getAttribute("aria-label") || a.textContent).trim().slice(0, 20)}] pos=${getComputedStyle(a).position} @${Math.round(A.top)} x ${b.tagName}[${(b.getAttribute("aria-label") || b.textContent).trim().slice(0, 20)}] pos=${getComputedStyle(b).position} @${Math.round(B.top)}`); } return out.slice(0, 8); });
    console.log(u.slice(0, 20), JSON.stringify(r, null, 1));
  }
  await p.goto("http://localhost:3100/account", { waitUntil: "load" }); await p.waitForTimeout(900); await p.screenshot({ path: path.resolve(__dirname, "../screenshots/ui-account-375.png") });
  await b.close();
})();
