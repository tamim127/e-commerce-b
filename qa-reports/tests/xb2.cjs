const pw = require("playwright-core"); const fs = require("fs"), path = require("path"); const BASE = "http://localhost:3100"; const out = {};
const TARGETS = [["pw-chromium", pw.chromium, {}], ["chrome", pw.chromium, { channel: "chrome" }], ["edge", pw.chromium, { channel: "msedge" }], ["firefox", pw.firefox, {}], ["webkit", pw.webkit, {}]];
(async () => {
  for (const [label, type, opts] of TARGETS) {
    const b = await type.launch(opts); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const r = {};
    try { await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(800); await p.locator("header nav[aria-label='প্রধান নেভিগেশন'] a[href='/category/beauty']").click(); await p.waitForURL("**/category/beauty"); await p.waitForTimeout(700); await p.goBack(); await p.waitForURL((u) => u.pathname === "/", { timeout: 8000 }); r.back = new URL(p.url()).pathname; await p.waitForTimeout(500); await p.goForward(); await p.waitForURL("**/category/beauty", { timeout: 8000 }); r.forward = new URL(p.url()).pathname; } catch (e) { r.historyError = String(e.message).split("\n")[0].slice(0, 90); }
    try { await p.goto(BASE + "/category/fashion", { waitUntil: "load" }); await p.waitForTimeout(1200); const heart = p.locator("main article button[aria-label*='উইশলিস্ট']").first(); await heart.click(); await p.waitForTimeout(500); await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500); r.wishlist = await p.locator("main article button[aria-label*='উইশলিস্ট']").first().getAttribute("aria-pressed"); } catch (e) { r.wishlistError = String(e.message).split("\n")[0].slice(0, 90); }
    out[label] = r; await b.close(); console.log(label, JSON.stringify(r));
  }
  fs.writeFileSync(path.resolve(__dirname, "../logs/xb2.json"), JSON.stringify(out, null, 1));
})();
