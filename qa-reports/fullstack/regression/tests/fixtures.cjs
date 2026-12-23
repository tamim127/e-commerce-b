process.on("uncaughtException", (e) => console.log("UNCAUGHT (continuing):", String(e && e.message).slice(0, 100)));
process.on("unhandledRejection", (e) => console.log("UNHANDLED (continuing):", String(e && e.message).slice(0, 100)));
// Fixture harness: a local mock feed + an isolated `next dev` per scenario (own distDir, own port).
const http = require("http"), { spawn, execSync } = require("child_process"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright-core");
const ROOT = path.resolve(__dirname, "../../../.."); const base = JSON.parse(fs.readFileSync(path.join(ROOT, "qa-reports/logs/dummyjson-base.json"), "utf8"));
const clone = (x) => JSON.parse(JSON.stringify(x)); const P = () => clone(base.products);
const long = "सुपार-".repeat(0) + "অত্যন্ত দীর্ঘ পণ্যের নাম ".repeat(12).slice(0, 300);
const FIX = {
  "long-title-300": () => { const p = P(); p[0].id = 99999; p[0].title = long; p[0].description = long; return { status: 200, body: { products: p } }; },
  "missing-images": () => { const p = P(); p.slice(0, 20).forEach((x) => { x.images = []; x.thumbnail = ""; }); p[20].images = ["https://invalid.invalid/x.png"]; p[20].thumbnail = "https://invalid.invalid/x.png"; return { status: 200, body: { products: p } }; },
  "empty-catalogue": () => ({ status: 200, body: { products: [] } }),
  "single-product": () => ({ status: 200, body: { products: P().slice(0, 1) } }),
  "1000-products": () => { const out = []; const src = P(); for (let i = 0; i < 1000; i++) { const x = clone(src[i % src.length]); x.id = 10000 + i; x.title = x.title + " #" + i; out.push(x); } return { status: 200, body: { products: out } }; },
  "missing-fields": () => { const p = P(); delete p[0].price; delete p[1].title; p[2].category = null; delete p[3].images; delete p[4].reviews; delete p[5].brand; delete p[6].rating; p[7].stock = "x"; delete p[8].tags; p[9] = null; return { status: 200, body: { products: p } }; },
  "out-of-stock": () => { const p = P(); p.forEach((x) => { x.stock = 0; x.availabilityStatus = "Out of Stock"; }); return { status: 200, body: { products: p } }; },
  "xss-title": () => { const p = P(); p[0].id = 99998; p[0].title = 'Evil </script><img src=x onerror="window.__xss=1"> "quote"'; p[0].description = '</script><script>window.__xss=2</script>'; return { status: 200, body: { products: p } }; },
  "api-500": () => ({ status: 500, body: { message: "boom" } }),
  "api-slow-12s": () => ({ status: 200, delay: 12000, body: { products: P() } }),
  "api-garbage": () => ({ status: 200, raw: "<html>not json</html>" }),
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = {};
(async () => {
  const only = process.argv[2] ? process.argv[2].split(",") : Object.keys(FIX); let port = 3140;
  for (const name of only) {
    const spec = FIX[name](); const feedPort = port + 100; const appPort = port++; const hits = { n: 0 };
    const feed = http.createServer(async (q, s) => { hits.n++; if (spec.delay) await sleep(spec.delay); s.writeHead(spec.status, { "content-type": spec.raw ? "text/html" : "application/json" }); s.end(spec.raw ?? JSON.stringify(spec.body)); }).listen(feedPort);
    const dist = ".next-fx-" + name; const env = { ...process.env, DEMO_FEED_URL: `http://127.0.0.1:${feedPort}`, NEXT_DIST_DIR: dist, NEXT_PUBLIC_APP_MODE: "demo" };
    const srv = spawn("npx", ["next", "dev", "-p", String(appPort)], { cwd: ROOT, env, shell: true, stdio: ["ignore", "pipe", "pipe"] }); let log = ""; srv.stdout.on("data", (d) => (log += d)); srv.stderr.on("data", (d) => (log += d));
    for (let i = 0; i < 60 && !/Ready|ready in/.test(log); i++) await sleep(1000);
    const out = { feedHits: 0, pages: {} }; const b = await chromium.launch({ channel: "chrome" }); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); 
    const probe = async (label, url, extra) => { const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 100))); const t0 = Date.now(); let status = 0; try { const r = await p.goto(`http://localhost:${appPort}${url}`, { waitUntil: "load", timeout: 120000 }); status = r.status(); await p.waitForTimeout(1500); } catch (e) { status = "ERR " + String(e.message).slice(0, 60); }
      const d = await p.evaluate(() => ({ h1: document.querySelector("h1")?.textContent?.trim().slice(0, 60) || null, cards: document.querySelectorAll("article").length, scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth, body: document.body.innerText.trim().length, errorUi: !!document.querySelector("[role=alert]") || /কিছু ভুল হয়েছে|আবার চেষ্টা করুন/.test(document.body.innerText), mainText: (document.querySelector("main")?.innerText || "").replace(/\s+/g, " ").slice(0, 400), empty: /পাওয়া যায়নি|খালি|কোনো পণ্য/.test(document.body.innerText), badImgs: [...document.images].filter((i) => i.complete && i.naturalWidth === 0 && i.currentSrc).length, badSrc: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).map((i) => (i.currentSrc || "(no src)").slice(-60) + " lazy=" + i.loading).slice(0, 3), fallbackIcons: document.querySelectorAll("[role=img][aria-label]").length })).catch(() => ({})); out.pages[label] = { extraKeys: 1, status, ms: Date.now() - t0, ...d, pageerrors: errs, ...(extra ? await extra(p).catch((e) => ({ extraErr: String(e).slice(0, 80) })) : {}) }; await p.close(); };
    try { await fetch("http://localhost:" + appPort + "/", { signal: AbortSignal.timeout(170000) }); await fetch("http://localhost:" + appPort + "/category/fashion", { signal: AbortSignal.timeout(100000) }); } catch {}
    await probe("home", "/"); await probe("category-fashion", "/category/fashion"); await probe("search", "/search?q=a"); await probe("category-any", "/category/men-clothing");
    const firstSlug = await (async () => { try { const r = await fetch(`http://localhost:${appPort}/api/product-slugs`); const j = await r.json(); return j.slugs?.[0] ?? j[0]; } catch { return null; } })(); out.firstSlug = firstSlug || null; if (firstSlug) await probe("product", "/product/" + firstSlug, async (p) => ({ title: await p.title(), hasBuy: await p.locator("button:has-text('কার্টে')").count(), xssFlag: await p.evaluate(() => window.__xss ?? null), rawScriptBreak: (await (await fetch(p.url())).text()).includes("</script><img"), ldJsonValid: await p.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].every((x) => { try { JSON.parse(x.textContent); return true; } catch { return false; } })) }));
    out.feedHits = hits.n; out.devLogErrors = (log.match(/\[catalog\][^\n]{0,140}/g) || []).slice(0, 2); results[name] = out; await b.close();
    try { execSync(`taskkill /PID ${srv.pid} /T /F`, { stdio: "ignore" }); } catch {} feed.close(); await sleep(1500); try { fs.rmSync(path.join(ROOT, dist), { recursive: true, force: true }); } catch {}
    console.log(name, JSON.stringify(Object.fromEntries(Object.entries(out.pages).map(([k, v]) => [k, `${v.status}|${v.ms}ms|cards${v.cards}|h1:${v.h1}|ovf${v.scrollW > v.clientW}|err${v.errorUi}|empty${v.empty}|bad${v.badImgs}|"${(v.mainText||"").slice(100,230)}"`]))).slice(0, 900)); fs.writeFileSync(path.join(ROOT, "qa-reports/logs/fixtures.json"), JSON.stringify(results, null, 1));
  }
})();
