const { chromium } = require("playwright-core"); const fs = require("fs"), path = require("path");
const BASE = "http://localhost:3209"; const out = {};
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  // grid + card alignment per viewport
  for (const [vn, w, h] of [["375", 375, 812], ["768", 768, 1024], ["1440", 1440, 900]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage();
    for (const [tn, url] of [["CATEGORY", "/category/fashion"], ["SEARCH", "/search?q=" + encodeURIComponent("ঘড়ি")]]) {
      await p.goto(BASE + url, { waitUntil: "load" }); await p.waitForTimeout(600);
      out[`GRID-${tn}-${vn}`] = await p.evaluate(() => { const cards = [...document.querySelectorAll("main article")].filter((c) => c.getBoundingClientRect().width > 0); const rows = {}; cards.forEach((c) => { const r = c.getBoundingClientRect(); (rows[Math.round(r.top)] ||= []).push({ h: Math.round(r.height), w: Math.round(r.width), l: Math.round(r.left) }); }); const R = Object.values(rows); const cols = R.length ? Math.max(...R.map((x) => x.length)) : 0; const ragged = R.filter((r) => new Set(r.map((x) => x.h)).size > 1).length; const widths = [...new Set(cards.map((c) => Math.round(c.getBoundingClientRect().width)))]; return { cards: cards.length, cols, rows: R.length, ragged, widths }; });
    }
    await ctx.close();
  }
  // styles at desktop
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage();
  const pages = {}; for (const [tn, url] of [["HOME", "/"], ["CATEGORY", "/category/fashion"], ["CART", "/cart"], ["ABOUT", "/about"], ["CONTACT", "/contact"], ["LOGIN", "/login"]]) { await p.goto(BASE + url, { waitUntil: "load" }); await p.waitForTimeout(500); pages[tn] = await p.evaluate(() => { const h = document.querySelector("header"), f = document.querySelector("footer"); return { hdrH: Math.round(h.getBoundingClientRect().height), hdrLinks: [...h.querySelectorAll("a")].map((a) => a.getAttribute("href")).join(","), ftrH: Math.round(f.getBoundingClientRect().height), ftrLinks: [...f.querySelectorAll("a")].map((a) => a.getAttribute("href")).join(","), ftrBg: !!f.querySelector("img"), ph: document.body.innerText.match(/example\.com|000000|lorem|TODO|placeholder|Lorem/gi) || [] }; }); }
  out.PAGES = pages;
  // placeholder / hard-coded content across site text
  out.FOOTER_CONTACT = await p.evaluate(() => document.querySelector("footer").innerText.replace(/\s+/g, " ").slice(0, 600));
  out.SOCIAL = await p.evaluate(() => [...document.querySelectorAll("footer a[target=_blank]")].map((a) => a.href));
  // button styles
  await p.goto(BASE + "/category/fashion", { waitUntil: "load" }); await p.waitForTimeout(500);
  out.BTN = await p.evaluate(() => { const bs = [...document.querySelectorAll("button, a[class*='bg-brand']")].filter((e) => e.getBoundingClientRect().width > 30); return [...new Set(bs.map((e) => { const cs = getComputedStyle(e); return `${cs.borderRadius}|h${Math.round(e.getBoundingClientRect().height)}|${cs.backgroundColor}`; }))].slice(0, 25); });
  // hover/focus states: product card, header link, button
  const st = {};
  const get = (sel) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return `${c.color}|${c.backgroundColor}|${c.boxShadow}|${c.transform}|${c.borderColor}`; }, sel);
  await p.goto(BASE + "/category/fashion", { waitUntil: "load" }); await p.waitForTimeout(600);
  const card = "main article"; const before = await get(card); await p.hover(card); await p.waitForTimeout(500); const after = await get(card); st.cardHover = { changed: before !== after, before, after };
  const link = "header nav a >> nth=1"; 
  const navL = await p.$("header nav[aria-label='প্রধান নেভিগেশন'] a >> nth=2"); if (navL) { const c0 = await navL.evaluate((e) => getComputedStyle(e).backgroundColor + "|" + getComputedStyle(e).color); await navL.hover(); await p.waitForTimeout(300); const c1 = await navL.evaluate((e) => getComputedStyle(e).backgroundColor + "|" + getComputedStyle(e).color); st.navHover = { changed: c0 !== c1, c0, c1 }; }
  await p.mouse.move(5, 5);
  // focus visibility: tab through first 12 focusables and check outline/ring
  await p.goto(BASE + "/", { waitUntil: "load" }); await p.waitForTimeout(600); const foc = [];
  for (let i = 0; i < 14; i++) { await p.keyboard.press("Tab"); const f = await p.evaluate(() => { const e = document.activeElement; const c = getComputedStyle(e); return { tag: e.tagName, lbl: (e.getAttribute("aria-label") || e.textContent || "").trim().slice(0, 20), outline: c.outlineStyle + " " + c.outlineWidth, ring: c.boxShadow !== "none" ? "shadow" : "-", vis: e.matches(":focus-visible") }; }); foc.push(f); }
  st.focus = foc; out.STATES = st;
  // disabled state example: checkout/cart empty? product out-of-stock unknown -> look for any disabled button style
  out.DISABLED = await p.evaluate(() => [...document.querySelectorAll("button:disabled")].slice(0, 3).map((b) => getComputedStyle(b).opacity + "|" + getComputedStyle(b).cursor));
  // favicon + logo
  out.FAV = {}; for (const f of ["/icon.png", "/apple-icon.png", "/favicon.ico"]) { const r = await p.request.get(BASE + f); out.FAV[f] = r.status() + " " + (r.headers()["content-type"] || ""); }
  out.ICONLINKS = await p.evaluate(() => [...document.querySelectorAll("link[rel~=icon],link[rel=apple-touch-icon]")].map((l) => l.rel + " " + l.getAttribute("href") + " " + (l.sizes || ""))); out.THEME = await p.evaluate(() => (document.querySelector('meta[name="theme-color"]') || {}).content);
  // CLS on home/category/product over 5s with scroll
  const cls = {}; for (const [tn, url] of [["HOME", "/"], ["CATEGORY", "/category/fashion"], ["PRODUCT", "/product/essence-mascara-lash-princess-1"]]) { for (const [vn, w, h] of [["375", 375, 812], ["1440", 1440, 900]]) { const c2 = await b.newContext({ viewport: { width: w, height: h } }); const q = await c2.newPage(); await q.addInitScript(() => { window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); }); await q.goto(BASE + url, { waitUntil: "load" }); await q.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 80)); } scrollTo(0, 0); }); await q.waitForTimeout(1500); cls[`${tn}-${vn}`] = await q.evaluate(() => +window.__cls.toFixed(4)); await c2.close(); } } out.CLS = cls;
  // animation / transition durations
  out.TRANS = await p.evaluate(() => [...new Set([...document.querySelectorAll("body *")].slice(0, 3000).map((e) => getComputedStyle(e).transitionDuration).filter((d) => d !== "0s"))]);
  await b.close(); fs.writeFileSync(path.resolve(__dirname, "../logs/ui-extra.json"), JSON.stringify(out, null, 1)); console.log(JSON.stringify({ GRID: Object.fromEntries(Object.entries(out).filter(([k]) => k.startsWith("GRID"))), PAGES: out.PAGES, STATES: { cardHover: out.STATES.cardHover && out.STATES.cardHover.changed, navHover: out.STATES.navHover && out.STATES.navHover.changed }, FAV: out.FAV, THEME: out.THEME, CLS: out.CLS, TRANS: out.TRANS, DISABLED: out.DISABLED, BTN: out.BTN.length }, null, 1));
})();
