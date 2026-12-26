import lighthouse from "lighthouse"; import * as chromeLauncher from "chrome-launcher";
const chromePath = "C:/Program Files/Google/Chrome/Application/chrome.exe";
for (let i = 0; i < 8; i++) {
  const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ["--headless=new", "--no-sandbox"] });
  const r = await lighthouse("http://localhost:3100/", { port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["performance"], formFactor: "desktop", screenEmulation: { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false } }, { extends: "lighthouse:default", settings: { throttlingMethod: "simulate", throttling: { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1 } } });
  const a = r.lhr.audits; const cls = a["cumulative-layout-shift"].numericValue; console.log("run", i, "CLS", cls.toFixed(3));
  if (cls > 0.1) { for (const k of ["layout-shifts", "cls-culprits-insight"]) { const it = a[k]?.details?.items; if (it) console.log(k, JSON.stringify(it.slice(0, 4)).slice(0, 1500)); } }
  await chrome.kill();
}
