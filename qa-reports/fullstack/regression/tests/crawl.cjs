const { chromium } = require("playwright-core");
const fs = require("fs"), path = require("path");
const BASE = "http://localhost:3209";
const OUT = path.resolve(__dirname, "..");
const sm = JSON.parse(fs.readFileSync(path.join(OUT, "logs/sitemap-paths.json"), "utf8"));
const prods = sm.filter((p) => p.startsWith("/product/")), cats = sm.filter((p) => p.startsWith("/category/"));
const routes = [
  "/", "/categories", "/search", "/search?q=" + encodeURIComponent("ঘড়ি"), "/search?q=zzzzqqq", "/about", "/contact", "/privacy-policy", "/terms", "/return-policy", "/track-order",
  "/cart", "/checkout", "/checkout/success", "/wishlist", "/login", "/register", "/forgot-password", "/account", "/account/profile", "/account/addresses", "/account/orders", "/account/orders/does-not-exist",
  cats[0], cats[1], "/category/books", "/category/men-clothing", "/category/does-not-exist",
  prods[0], prods[4], prods[40], prods[100], prods[prods.length - 1], "/product/does-not-exist", "/no-such-page",
];
const VPS = [["375x812", 375, 812], ["768x1024", 768, 1024], ["1440x900", 1440, 900]];
const slug = (r) => (r === "/" ? "home" : r.replace(/[^a-z0-9]+/gi, "_").replace(/^_|_$/g, "").slice(0, 60));
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const res = [];
  for (const [vn, w, h] of VPS) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: "bn-BD" });
    for (const r of routes) {
      const page = await ctx.newPage();
      const con = [], perr = [], badreq = [], failed = [];
      page.on("console", (m) => { if (["error", "warning"].includes(m.type())) con.push(m.type() + ": " + m.text().slice(0, 200)); });
      page.on("pageerror", (e) => perr.push(String(e).slice(0, 200)));
      page.on("response", (rs) => { if (rs.status() >= 400) badreq.push(rs.status() + " " + rs.url().slice(0, 120)); });
      page.on("requestfailed", (q) => failed.push(q.url().slice(0, 120) + " " + (q.failure() || {}).errorText));
      let status = 0, err = null, t0 = Date.now();
      try { const resp = await page.goto(BASE + r, { waitUntil: "load", timeout: 45000 }); status = resp.status(); await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => {}); await page.waitForTimeout(400); } catch (e) { err = String(e.message).slice(0, 120); }
      const d = err ? {} : await page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const off = [];
        document.querySelectorAll("body *").forEach((el) => { const rc = el.getBoundingClientRect(); if (rc.width > 0 && (rc.right > vw + 1 || rc.left < -1)) { let p = el, clipped = false; while ((p = p.parentElement)) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") { clipped = true; break; } } if (!clipped && off.length < 5) off.push((el.tagName + "." + String(el.className).split(" ").slice(0, 3).join(".")).slice(0, 80) + " r=" + Math.round(rc.right)); } });
        const md = document.querySelector('meta[name="description"]');
        return {
          title: document.title, lang: document.documentElement.lang, desc: md ? md.content : null,
          canonical: (document.querySelector('link[rel="canonical"]') || {}).href || null,
          og: ["og:title", "og:description", "og:image"].map((p) => { const m = document.querySelector(`meta[property="${p}"]`); return m ? m.content.slice(0, 80) : null; }),
          robots: (document.querySelector('meta[name="robots"]') || {}).content || null,
          h1: document.querySelectorAll("h1").length, h1text: (document.querySelector("h1") || {}).textContent || null,
          scrollW: document.documentElement.scrollWidth, clientW: vw, overflowEls: off,
          links: document.querySelectorAll("a[href]").length, buttons: document.querySelectorAll("button").length, forms: document.querySelectorAll("form").length, inputs: document.querySelectorAll("input,select,textarea").length,
          imgs: document.images.length, brokenImgs: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc).map((i) => i.currentSrc.slice(0, 100)).slice(0, 5),
          noAlt: [...document.images].filter((i) => !i.hasAttribute("alt")).length,
          jsonld: document.querySelectorAll('script[type="application/ld+json"]').length, bodyText: document.body.innerText.trim().length,
          h2plus: [...document.querySelectorAll("h1,h2,h3,h4")].map((x) => +x.tagName[1]).join(""),
        };
      });
      const shot = `screenshots/${vn}-${slug(r)}.png`;
      if (!err && (vn !== "768x1024")) await page.screenshot({ path: path.join(OUT, shot), fullPage: false }).catch(() => {});
      res.push({ route: r, vp: vn, status, err, ms: Date.now() - t0, ...d, console: con, pageerrors: perr, badreq, failed, shot: err ? null : shot });
      await page.close();
    }
    await ctx.close();
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, "logs/crawl.json"), JSON.stringify(res, null, 1));
  console.log("crawled", res.length, "loads;", "errors:", res.filter((x) => x.err).length);
})();
