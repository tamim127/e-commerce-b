import lighthouse from "lighthouse"; import * as chromeLauncher from "chrome-launcher";
const chromePath = "C:/Program Files/Google/Chrome/Application/chrome.exe";
for (let i = 0; i < 8; i++) {
  const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ["--headless=new", "--no-sandbox"] });
  const r = await lighthouse("http://localhost:3100/", { port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["performance"], formFactor: "desktop", screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false } }, { extends: "lighthouse:default", settings: { throttlingMethod: "simulate", throttling: { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1 } } });
  const cls = r.lhr.audits["cumulative-layout-shift"].numericValue; console.log("run", i, cls.toFixed(3));
  if (cls > 0.1) { const ev = (r.artifacts.Trace?.traceEvents || []).filter((e) => e.name === "LayoutShift" && e.args?.data?.is_main_frame); const t0 = (r.artifacts.Trace.traceEvents.find((e) => e.name === "navigationStart") || {}).ts || 0; for (const e of ev) console.log("  shift", e.args.data.score?.toFixed(3), "at", Math.round((e.ts - t0) / 1000), "ms", JSON.stringify(e.args.data.impacted_nodes?.slice(0, 3).map((n) => ({ old: n.old_rect, new: n.new_rect, id: n.node_id }))).slice(0, 400)); break; }
  await chrome.kill();
}
