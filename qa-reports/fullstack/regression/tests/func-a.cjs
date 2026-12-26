const { chromium } = require("playwright-core"); const fs = require("fs"), path = require("path"); const BASE = "http://localhost:3209"; const out = {};
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  // T1: no-op button scan (reduced motion stops hero autoplay noise)
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }); const p = await ctx.newPage(); out.noop = {};
  const pages = { HOME: "/", CATEGORY: "/category/fashion", PRODUCT: "/product/essence-mascara-lash-princess-1", WISHLIST: "/wishlist", CONTACT: "/contact", LOGIN: "/login", REGISTER: "/register", TRACK: "/track-order" };
  for (const [name, url] of Object.entries(pages)) {
    await p.goto(BASE + url, { waitUntil: "load" }); await p.waitForTimeout(600);
    const labels = await p.evaluate(() => [...document.querySelectorAll("button")].map((b, i) => ({ i, label: (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 40), vis: b.getBoundingClientRect().width > 0 && !b.closest("[inert]"), disabled: b.disabled, type: b.type })).filter((x) => x.vis));
    out.noop[name] = [];
    for (const x of labels) {
      await p.goto(BASE + url, { waitUntil: "load" }); await p.waitForTimeout(350);
      const btn = p.locator("button").nth(x.i); if (!(await btn.isVisible().catch(() => false))) continue;
      await p.evaluate(() => { window.__mut = 0; window.__obs?.disconnect(); window.__obs = new MutationObserver((m) => { window.__mut += m.length; }); window.__obs.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true }); });
      const u0 = p.url(); const store0 = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).map((k) => localStorage.getItem(k)))); let err = null;
      try { await btn.click({ timeout: 2500 }); } catch (e) { err = e.message.split("\n")[0].slice(0, 60); }
      await p.waitForTimeout(450);
      const mut = await p.evaluate(() => window.__mut || 0); const store1 = await p.evaluate(() => JSON.stringify(Object.keys(localStorage).map((k) => localStorage.getItem(k))));
      out.noop[name].push({ label: x.label, disabled: x.disabled, err, urlChanged: p.url() !== u0, mutations: mut, storageChanged: store0 !== store1, effect: p.url() !== u0 || mut > 0 || store0 !== store1 });
    }
  }
  fs.writeFileSync(path.resolve(__dirname, "../logs/func-a.json"), JSON.stringify(out, null, 1));
  for (const [n, a] of Object.entries(out.noop)) console.log(n, a.length, "buttons; no visible effect:", a.filter((x) => !x.effect).map((x) => x.label + (x.err ? "[" + x.err + "]" : "")).join(" | "));
  await b.close();
})();
