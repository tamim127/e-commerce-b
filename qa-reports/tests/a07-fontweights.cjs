// A07 (BUG-043): which Hind Siliguri weights render where. For each page: characters per weight x script (whole page and first
// mobile viewport), example elements, and the FontFace files the browser actually loaded. usage: node a07-fontweights.cjs [base] [out.json]
const { chromium } = require("playwright-core"); const fs = require("fs");
const BASE = process.argv[2] || "http://localhost:3207"; const OUT = process.argv[3];
const pages = ["/", "/category/fashion", "/product/essence-mascara-lash-princess-1", "/search?q=watch", "/categories", "/cart", "/checkout", "/login", "/register", "/wishlist", "/track-order", "/contact", "/about", "/account"];
(async () => { const b = await chromium.launch({ channel: "chrome" }); const all = {};
  for (const [vw, vh, label] of [[412, 823, "mobile"], [1350, 940, "desktop"]]) for (const u of pages) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
    await p.goto(BASE + u, { waitUntil: "load" }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(600);
    const r = await p.evaluate(() => { const out = { page: {}, viewport: {}, examples: {}, loaded: [] }; const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const script = (ch) => (/[\u0980-\u09FF]/.test(ch) ? "bengali" : /[A-Za-z]/.test(ch) ? "latin" : /[0-9]/.test(ch) ? "digit" : /\s/.test(ch) ? null : "other");
      let n; while ((n = tw.nextNode())) { const el = n.parentElement; if (!el) continue; const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none") continue; if (!/Hind/i.test(cs.fontFamily)) continue;
        const rects = (() => { const rg = document.createRange(); rg.selectNodeContents(n); return [...rg.getClientRects()]; })(); if (!rects.length || rects.every((x) => x.width === 0)) continue;
        if (el.closest("[aria-hidden=true],.sr-only") && !el.closest("main,header,footer,nav")) continue;
        const w = cs.fontWeight; const inVp = rects.some((x) => x.bottom > 0 && x.top < innerHeight && x.right > 0 && x.left < innerWidth);
        for (const ch of n.textContent) { const s = script(ch); if (!s) continue; const k = w + ":" + s; out.page[k] = (out.page[k] || 0) + 1; if (inVp) out.viewport[k] = (out.viewport[k] || 0) + 1; }
        if (!out.examples[w] || out.examples[w].length < 4) { const t = n.textContent.trim().slice(0, 30); if (t) (out.examples[w] ||= []).push(`${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 3).join(".")}: ${t}`); } }
      document.fonts.forEach((f) => { if (f.status === "loaded") out.loaded.push(`${f.family} ${f.weight} ${f.unicodeRange.slice(0, 12)}`); }); return out; });
    all[`${label} ${u}`] = r; await ctx.close(); }
  await b.close(); if (OUT) fs.writeFileSync(OUT, JSON.stringify(all, null, 1));
  const tot = {}; for (const [k, r] of Object.entries(all)) { const ws = [...new Set(Object.keys(r.page).map((x) => x.split(":")[0]))].sort(); const vw = [...new Set(Object.keys(r.viewport).map((x) => x.split(":")[0]))].sort(); console.log(k.padEnd(52), "weights:", ws.join(","), "| first viewport:", vw.join(","), "| loaded faces:", r.loaded.length);
    for (const [kk, v] of Object.entries(r.page)) tot[kk] = (tot[kk] || 0) + v; }
  console.log("chars per weight:script over all pages", JSON.stringify(tot)); })();
