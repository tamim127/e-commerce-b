// Repeatable Lighthouse measurement: N runs per page/form factor, with LCP breakdown and resource totals.
import lighthouse from "lighthouse"; import * as chromeLauncher from "chrome-launcher"; import fs from "fs"; import path from "path"; import { fileURLToPath } from "url";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE || "http://localhost:3100"; const N = +(process.env.N || 5); const OUT = process.env.OUT || path.resolve(__dirname, "../logs/perf-run.json");
const forms = (process.env.FORMS || "mobile").split(","); const pages = Object.fromEntries((process.env.PAGES || "HOME:/,CATEGORY:/category/fashion").split(",").map((p) => p.split(":")));
const chromePath = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const stat = (a) => ({ med: Math.round(med(a) * 1000) / 1000, min: Math.min(...a), max: Math.max(...a) });
const results = {};
for (const form of forms) for (const [name, url] of Object.entries(pages)) {
  const runs = [];
  for (let i = 0; i < N; i++) {
    const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ["--headless=new", "--no-sandbox"] });
    try {
      const flags = { port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["performance", "accessibility", "best-practices", "seo"], formFactor: form, screenEmulation: form === "mobile" ? { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false } : { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false } };
      const cfg = form === "desktop" ? { extends: "lighthouse:default", settings: { throttlingMethod: "simulate", throttling: { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1 } } } : undefined;
      const r = await lighthouse(BASE + url, flags, cfg); const lhr = r.lhr; const a = lhr.audits;
      const items = a["network-requests"]?.details?.items || []; const sum = (f) => items.filter(f).reduce((n, x) => n + (x.transferSize || 0), 0);
      const lcpb = a["lcp-breakdown-insight"]?.details?.items?.[0]?.items || []; const sub = Object.fromEntries((lcpb || []).map((x) => [x.subpart, Math.round(x.duration)]));
      const lcpEl = a["largest-contentful-paint-element"]?.details?.items?.[0]?.items?.[0]?.node;
      runs.push({ perf: Math.round(lhr.categories.performance.score * 100), a11y: Math.round(lhr.categories.accessibility.score * 100), bp: Math.round(lhr.categories["best-practices"].score * 100), seo: Math.round(lhr.categories.seo.score * 100), fcp: a["first-contentful-paint"].numericValue, lcp: a["largest-contentful-paint"].numericValue, cls: a["cumulative-layout-shift"].numericValue, tbt: a["total-blocking-time"].numericValue, si: a["speed-index"].numericValue, ttfb: a["server-response-time"]?.numericValue || 0, jsKB: sum((x) => x.resourceType === "Script") / 1024, imgKB: sum((x) => x.resourceType === "Image") / 1024, fontKB: sum((x) => x.resourceType === "Font") / 1024, cssKB: sum((x) => x.resourceType === "Stylesheet") / 1024, totalKB: sum(() => true) / 1024, reqs: items.length, longTasks: (a["long-tasks"]?.details?.items || []).length, mainThread: a["mainthread-work-breakdown"]?.numericValue || 0, bootup: a["bootup-time"]?.numericValue || 0, unusedJsKB: (a["unused-javascript"]?.details?.overallSavingsBytes || 0) / 1024, sub, lcpEl: lcpEl ? (lcpEl.selector || "") + " | " + (lcpEl.snippet || "").slice(0, 110) : null });
    } catch (e) { runs.push({ error: String(e.message).slice(0, 100) }); } finally { await chrome.kill(); }
  }
  const ok = runs.filter((r) => !r.error); const k = `${form}-${name}`;
  results[k] = { n: ok.length, errors: runs.filter((r) => r.error).length, metrics: Object.fromEntries(["perf", "a11y", "bp", "seo", "fcp", "lcp", "cls", "tbt", "si", "ttfb", "jsKB", "imgKB", "fontKB", "cssKB", "totalKB", "reqs", "longTasks", "mainThread", "bootup", "unusedJsKB"].map((m) => [m, stat(ok.map((r) => r[m]))])), lcpParts: Object.fromEntries(["timeToFirstByte", "resourceLoadDelay", "resourceLoadDuration", "elementRenderDelay"].map((p) => [p, stat(ok.map((r) => r.sub[p] ?? 0))])), lcpEl: ok.map((r) => r.lcpEl), raw: ok };
  fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
  const m = results[k].metrics; console.log(k, "perf", m.perf.med, `[${m.perf.min}-${m.perf.max}]`, "LCP", Math.round(m.lcp.med), `[${Math.round(m.lcp.min)}-${Math.round(m.lcp.max)}]`, "FCP", Math.round(m.fcp.med), "TBT", Math.round(m.tbt.med), "CLS", m.cls.med.toFixed(3), "JS", Math.round(m.jsKB.med), "IMG", Math.round(m.imgKB.med), "TOT", Math.round(m.totalKB.med), "reqs", m.reqs.med, "LT", m.longTasks.med, "parts", JSON.stringify(Object.fromEntries(Object.entries(results[k].lcpParts).map(([p, s]) => [p, Math.round(s.med)]))));
}
