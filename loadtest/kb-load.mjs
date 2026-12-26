#!/usr/bin/env node
/**
 * KroyBela load / abuse test driver. No dependencies: Node 18+ built-in fetch and a virtual-user (VU) pool.
 *
 * SAFETY: this script refuses to run unless BOTH targets are loopback (127.0.0.1 / localhost / ::1), the ports are
 * not a protected one (3000, 3390 = live web, 4000 = live API inside docker), and KB_LOADTEST_ALLOW=1 is set.
 * It can never be pointed at kroybela.dpdns.org or any other host. Run it ONLY against a snapshot stack that you
 * started yourself on your own ports with a throwaway database (see loadtest/README.md).
 *
 * Usage (PowerShell):
 *   $env:KB_LOADTEST_ALLOW="1"; $env:KB_API_URL="http://127.0.0.1:4150"; $env:KB_WEB_URL="http://127.0.0.1:3250"
 *   node loadtest/kb-load.mjs smoke
 *   node loadtest/kb-load.mjs ramp --peak 1000 --minutes 5
 *   node loadtest/kb-load.mjs spike --peak 1000 --rampSec 10 --holdSec 60
 *   node loadtest/kb-load.mjs soak --vus 200 --minutes 15
 *   node loadtest/kb-load.mjs abuse-login | abuse-track | abuse-cart | abuse-all
 *
 * Env:
 *   KB_API_URL        API origin (required), e.g. http://127.0.0.1:4150 (paths used: /api/v1/...)
 *   KB_WEB_URL        Next web origin (optional). Without it the page scenarios (home, category, product HTML) are skipped.
 *   KB_VU_IPS=1       give every VU its own fake client IP in X-Forwarded-For (needs TRUST_PROXY=1 on the test API),
 *                     so 1000 VUs behave like 1000 visitors instead of one IP hitting the per-IP limits. Default 1.
 *   KB_LOGIN_EMAIL / KB_LOGIN_PASSWORD   seeded test customer (e.g. customer@example.test + SEED_DEV_PASSWORD). Optional.
 *   KB_THINK_MS       mean think time between steps (default 1500). 0 = hammer.
 *   KB_WATCH_PIDS     comma list of Windows PIDs of YOUR OWN test processes; their working set is sampled every 10 s.
 *   KB_OUT            write the JSON report to this file.
 * Exit code: 0 = every pass criterion met, 1 = at least one failed, 2 = refused / bad usage.
 */
import { execFile } from "node:child_process";
import { writeFileSync } from "node:fs";
import { monitorEventLoopDelay } from "node:perf_hooks";

// ---------- safety guard ----------
const PROTECTED_PORTS = new Set(["3000", "3390", "4000", "3209", "4109", "54329", "6379"]);
function guard(name, raw, required) {
  if (!raw) {
    if (required) die(`${name} is required`);
    return null;
  }
  let u;
  try { u = new URL(raw); } catch { die(`${name} is not a URL: ${raw}`); }
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!["127.0.0.1", "localhost", "::1"].includes(host)) die(`${name}: refusing non-loopback host "${host}". Load tests run only against a local snapshot stack.`);
  if (!u.port || PROTECTED_PORTS.has(u.port)) die(`${name}: refusing port "${u.port || "(default)"}". Use your own explicit port for the snapshot stack.`);
  return u.origin;
}
function die(msg) { console.error(`REFUSED: ${msg}`); process.exit(2); }
if (process.env.KB_LOADTEST_ALLOW !== "1") die("set KB_LOADTEST_ALLOW=1 to confirm this targets a local snapshot stack");
const API = guard("KB_API_URL", process.env.KB_API_URL, true);
const WEB = guard("KB_WEB_URL", process.env.KB_WEB_URL, false);
const V1 = `${API}/api/v1`;

// ---------- args ----------
const [scenario = "smoke", ...rest] = process.argv.slice(2);
const arg = (k, d) => { const i = rest.indexOf(`--${k}`); return i >= 0 ? Number(rest[i + 1]) : d; };
const THINK = Number(process.env.KB_THINK_MS ?? 1500);
const VU_IPS = process.env.KB_VU_IPS !== "0";
const LOGIN_EMAIL = process.env.KB_LOGIN_EMAIL;
const LOGIN_PASSWORD = process.env.KB_LOGIN_PASSWORD;

// ---------- metrics ----------
const stats = new Map(); // step -> { n, lat: number[], status: {code: n}, neterr: n }
/** Every 503 the generator saw, and how many lacked Retry-After (the API's load shedding must always send it). */
const shed503 = { total: 0, noRetryAfter: 0, retryAfter: new Set() };
const timeline = []; // 10 s buckets: { t, rps, err, p95 }
let bucket = { n: 0, err: 0, lat: [] };
function record(step, ms, status, neterr) {
  let s = stats.get(step);
  if (!s) stats.set(step, (s = { n: 0, lat: [], status: {}, neterr: 0 }));
  s.n++;
  if (neterr) s.neterr++;
  else { s.lat.push(ms); s.status[status] = (s.status[status] ?? 0) + 1; }
  bucket.n++;
  if (neterr || status >= 500) bucket.err++;
  bucket.lat.push(ms);
}
const pct = (arr, p) => { if (!arr.length) return 0; const a = [...arr].sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))]; };

// ---------- HTTP with a tiny per-VU cookie jar ----------
let vuSeq = 0;
function newVu() {
  const id = ++vuSeq;
  const ip = `10.${(id >> 16) & 255}.${(id >> 8) & 255}.${id & 255}`;
  return { id, ip, jar: new Map(), csrfOrigin: WEB ?? API };
}
function cookieHeader(vu) { return [...vu.jar].map(([k, v]) => `${k}=${v}`).join("; "); }
function eat(vu, res) {
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    const k = pair.slice(0, i).trim(), v = pair.slice(i + 1).trim();
    if (/max-age=0|expires=thu, 01 jan 1970/i.test(c)) vu.jar.delete(k); else vu.jar.set(k, v);
  }
}
async function call(vu, step, method, url, body, extra = {}) {
  const headers = { accept: "application/json", ...extra };
  if (VU_IPS && !extra["x-forwarded-for"]) headers["x-forwarded-for"] = vu.ip;
  if (vu.jar.size) headers.cookie = cookieHeader(vu);
  if (body !== undefined) { headers["content-type"] = "application/json"; headers.origin = vu.csrfOrigin; }
  const t0 = performance.now();
  try {
    const res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30_000), redirect: "manual" });
    const text = await res.text();
    eat(vu, res);
    if (res.status === 503) { shed503.total++; if (!res.headers.get("retry-after")) shed503.noRetryAfter++; else shed503.retryAfter.add(res.headers.get("retry-after")); }
    record(step, performance.now() - t0, res.status, false);
    let json; try { json = JSON.parse(text); } catch { /* html */ }
    return { status: res.status, json, headers: res.headers };
  } catch {
    record(step, performance.now() - t0, 0, true);
    return { status: 0 };
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const think = () => (THINK > 0 ? sleep(THINK * (0.5 + Math.random())) : Promise.resolve());
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- catalogue discovery (one-off, not counted) ----------
const catalogue = { products: [], categories: [], terms: ["লাল", "shirt", "phone", "cream", "bag", "watch", "জুতা", "oil"] };
async function discover() {
  const vu = newVu();
  const r = await fetch(`${V1}/products?pageSize=50`, { headers: { accept: "application/json" } }).then((x) => x.json()).catch(() => null);
  const items = r?.items ?? r?.data?.items ?? [];
  catalogue.products = items.filter((p) => p.id && p.slug).map((p) => ({ id: p.id, slug: p.slug, name: p.name, variantId: p.variants?.[0]?.id }));
  const c = await fetch(`${V1}/categories`, { headers: { accept: "application/json" } }).then((x) => x.json()).catch(() => null);
  const cats = Array.isArray(c) ? c : (c?.items ?? []);
  catalogue.categories = cats.filter((x) => x.slug).map((x) => x.slug);
  if (!catalogue.products.length) die("no products found on the test stack: seed it first (npm run db:seed:dev with NODE_ENV=development)");
  void vu;
}

// ---------- journeys ----------
const withoutVariant = () => catalogue.products.filter((p) => !p.variantId);
async function browse(vu) {
  if (WEB) await call(vu, "web:home", "GET", `${WEB}/`, undefined, { accept: "text/html" });
  await think();
  const cat = catalogue.categories.length ? pick(catalogue.categories) : null;
  if (cat) {
    if (WEB) await call(vu, "web:category", "GET", `${WEB}/category/${cat}`, undefined, { accept: "text/html" });
    await call(vu, "api:category-list", "GET", `${V1}/products?category=${cat}&pageSize=20`);
  }
  await think();
  const p = pick(catalogue.products);
  if (WEB) await call(vu, "web:product", "GET", `${WEB}/product/${p.slug}`, undefined, { accept: "text/html" });
  await call(vu, "api:product", "GET", `${V1}/products/${p.slug}`);
  await think();
  await call(vu, "api:search", "GET", `${V1}/products?q=${encodeURIComponent(pick(catalogue.terms))}&pageSize=20`);
  return p;
}
async function buy(vu, p) {
  const pool = withoutVariant();
  const target = p.variantId ? pick(pool.length ? pool : catalogue.products) : p;
  const add = await call(vu, "api:add-to-cart", "POST", `${V1}/cart/items`, { productId: target.id, ...(target.variantId ? { variantId: target.variantId } : {}), quantity: 1 });
  await think();
  if (add.status === 200) await call(vu, "api:checkout-quote", "POST", `${V1}/checkout/quote`, { shippingMethodId: "standard", shippingAddress: { division: "Dhaka", district: "Dhaka" } });
}
async function login(vu) {
  if (!LOGIN_EMAIL || !LOGIN_PASSWORD) return;
  await call(vu, "api:login", "POST", `${V1}/auth/login`, { email: LOGIN_EMAIL, password: LOGIN_PASSWORD });
}
async function journey(vu) {
  const p = await browse(vu);
  const r = Math.random();
  if (r < 0.25) await buy(vu, p);
  if (r > 0.97) await login(vu);
}

// ---------- scheduler: VU target over time ----------
async function runStages(stages, runner) {
  const t0 = Date.now();
  let target = 0, active = 0, stop = false, peak = 0;
  const loop = async () => {
    const vu = newVu();
    active++;
    peak = Math.max(peak, active);
    try { while (!stop && active <= target) await runner(vu); } finally { active--; }
  };
  const spawn = () => { while (active < target) loop(); };
  let elapsed = 0;
  const ticker = setInterval(() => {
    const t = (Date.now() - t0) / 1000;
    let acc = 0, from = 0;
    for (const s of stages) {
      if (t <= acc + s.sec) { target = Math.round(from + ((s.to - from) * (t - acc)) / Math.max(1, s.sec)); break; }
      acc += s.sec; from = s.to; target = s.to;
    }
    spawn();
    elapsed = t;
  }, 500);
  const total = stages.reduce((a, s) => a + s.sec, 0);
  await sleep(total * 1000);
  stop = true; target = 0; clearInterval(ticker);
  await sleep(2000);
  return { seconds: total, peakVus: peak, elapsed };
}

// ---------- abuse scenarios: must see 429, must not see 5xx / network errors ----------
async function abuseLogin() {
  const vu = newVu();
  const fixed = { "x-forwarded-for": "198.51.100.77" };
  const email = LOGIN_EMAIL ?? "customer@example.test";
  const out = { name: "abuse-login (same IP+email, wrong password x40)", codes: {} };
  for (let i = 0; i < 40; i++) { const r = await call(vu, "abuse:login-brute", "POST", `${V1}/auth/login`, { email, password: `wrong-${i}-Passw0rd!` }, fixed); out.codes[r.status] = (out.codes[r.status] ?? 0) + 1; }
  const out2 = { name: "abuse-login (one IP, 60 different emails)", codes: {} };
  for (let i = 0; i < 60; i++) { const r = await call(vu, "abuse:login-stuffing", "POST", `${V1}/auth/login`, { email: `stuff${i}@example.test`, password: "Wrong-Passw0rd!" }, fixed); out2.codes[r.status] = (out2.codes[r.status] ?? 0) + 1; }
  return [out, out2];
}
async function abuseTrack() {
  const vu = newVu();
  const fixed = { "x-forwarded-for": "198.51.100.78" };
  const out = { name: "abuse-track (enumerate phones x30)", codes: {} };
  for (let i = 0; i < 30; i++) { const r = await call(vu, "abuse:track-enum", "POST", `${V1}/orders/track`, { orderNumber: `KB-261223-${String(100000 + i).slice(-6)}`, phone: `0171${String(1000000 + i).slice(-7)}` }, fixed); out.codes[r.status] = (out.codes[r.status] ?? 0) + 1; }
  return [out];
}
async function abuseCart() {
  const fixed = { "x-forwarded-for": "198.51.100.79" };
  const out = { name: "abuse-cart (400 cookie-less add-to-cart from one IP, 50 parallel)", codes: {} };
  const p = withoutVariant()[0] ?? catalogue.products[0];
  let left = 400;
  await Promise.all(Array.from({ length: 50 }, async () => {
    while (left-- > 0) { const vu = newVu(); const r = await call(vu, "abuse:cart-flood", "POST", `${V1}/cart/items`, { productId: p.id, quantity: 1 }, fixed); out.codes[r.status] = (out.codes[r.status] ?? 0) + 1; }
  }));
  const out2 = { name: "abuse-cart (one cart, quantity spam x200)", codes: {} };
  const vu = newVu();
  for (let i = 0; i < 200; i++) { const r = await call(vu, "abuse:cart-qty", "POST", `${V1}/cart/items`, { productId: p.id, quantity: 99 }, fixed); out2.codes[r.status] = (out2.codes[r.status] ?? 0) + 1; }
  return [out, out2];
}

// ---------- memory sampling of your own test processes ----------
const memSamples = [];
function sampleMem() {
  const pids = (process.env.KB_WATCH_PIDS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!pids.length) return null;
  const tick = () => execFile("powershell.exe", ["-NoProfile", "-Command", `Get-Process -Id ${pids.join(",")} -ErrorAction SilentlyContinue | ForEach-Object { "$($_.Id) $([math]::Round($_.WorkingSet64/1MB))" }`], (e, out) => {
    if (e) return;
    memSamples.push({ t: Math.round(performance.now() / 1000), mb: Object.fromEntries(out.trim().split(/\r?\n/).filter(Boolean).map((l) => l.split(" "))) });
  });
  tick();
  return setInterval(tick, 10_000);
}

// ---------- main ----------
const lag = monitorEventLoopDelay({ resolution: 20 }); lag.enable();
const bucketTimer = setInterval(() => {
  const l = bucket.lat; timeline.push({ t: timeline.length * 10, rps: +(bucket.n / 10).toFixed(1), errPct: bucket.n ? +((bucket.err / bucket.n) * 100).toFixed(2) : 0, p95: Math.round(pct(l, 95)) });
  bucket = { n: 0, err: 0, lat: [] };
}, 10_000);
const memTimer = sampleMem();

await discover();
console.log(`scenario=${scenario} api=${API} web=${WEB ?? "(none, page steps skipped)"} products=${catalogue.products.length} categories=${catalogue.categories.length} thinkMs=${THINK} perVuIp=${VU_IPS}`);

let meta = {}, abuse = [];
const minutes = arg("minutes", 5);
switch (scenario) {
  case "smoke": meta = await runStages([{ sec: 5, to: arg("vus", 20) }, { sec: arg("seconds", 30) - 5, to: arg("vus", 20) }], journey); break;
  case "ramp": { const peak = arg("peak", 100); meta = await runStages([{ sec: minutes * 40, to: peak }, { sec: minutes * 20, to: peak }], journey); break; } // 4/5 ramp, 1/5 hold
  case "spike": { const peak = arg("peak", 1000); meta = await runStages([{ sec: arg("rampSec", 10), to: peak }, { sec: arg("holdSec", 60), to: peak }, { sec: 10, to: 0 }], journey); break; }
  case "soak": { const v = arg("vus", 200); meta = await runStages([{ sec: 60, to: v }, { sec: minutes * 60 - 60, to: v }], journey); break; }
  case "abuse-login": abuse = await abuseLogin(); break;
  case "abuse-track": abuse = await abuseTrack(); break;
  case "abuse-cart": abuse = await abuseCart(); break;
  case "abuse-all": abuse = [...(await abuseLogin()), ...(await abuseTrack()), ...(await abuseCart())]; break;
  default: die(`unknown scenario ${scenario}`);
}
clearInterval(bucketTimer); if (memTimer) clearInterval(memTimer);

// ---------- report + pass criteria ----------
const rows = [...stats].map(([step, s]) => {
  const e5 = Object.entries(s.status).filter(([c]) => +c >= 500).reduce((a, [, n]) => a + n, 0);
  return { step, n: s.n, rps: meta.seconds ? +(s.n / meta.seconds).toFixed(1) : undefined, p50: Math.round(pct(s.lat, 50)), p95: Math.round(pct(s.lat, 95)), p99: Math.round(pct(s.lat, 99)), s2xx: Object.entries(s.status).filter(([c]) => c < 300).reduce((a, [, n]) => a + n, 0), s429: s.status[429] ?? 0, s4xx: Object.entries(s.status).filter(([c]) => c >= 400 && c < 500 && c != 429).reduce((a, [, n]) => a + n, 0), s5xx: e5, neterr: s.neterr };
});
console.table(rows);
const failures = [];
const P95_LIMIT = { "web:home": 800, "web:category": 1200, "web:product": 1200, "api:category-list": 800, "api:product": 600, "api:search": 1000, "api:add-to-cart": 800, "api:checkout-quote": 1000, "api:login": 1500 };
if (!scenario.startsWith("abuse")) {
  const real = rows.filter((r) => !r.step.startsWith("abuse:"));
  const total = real.reduce((a, r) => a + r.n, 0);
  const bad = real.reduce((a, r) => a + r.s5xx + r.neterr, 0);
  const errPct = total ? (bad / total) * 100 : 0;
  console.log(`requests=${total} 5xx+network errors=${bad} (${errPct.toFixed(2)}%) peakVus=${meta.peakVus} generatorLoopLag p99=${(lag.percentile(99) / 1e6).toFixed(0)}ms`);
  if (errPct > 1) failures.push(`error rate ${errPct.toFixed(2)}% > 1%`);
  for (const r of real) if (P95_LIMIT[r.step] && r.p95 > P95_LIMIT[r.step] && scenario !== "spike") failures.push(`${r.step} p95 ${r.p95}ms > ${P95_LIMIT[r.step]}ms`);
  if (scenario === "spike") for (const r of real) if (r.p95 > 5000) failures.push(`${r.step} p95 ${r.p95}ms > 5000ms during spike`);
  if (lag.percentile(99) / 1e6 > 200) console.log("WARNING: the load generator itself is saturated (loop lag > 200 ms); the numbers are not trustworthy. Run it from a second machine or reduce VUs.");
  if (memSamples.length > 3) {
    const keys = Object.keys(memSamples[0].mb);
    for (const k of keys) { const first = +memSamples[1]?.mb[k], last = +memSamples.at(-1).mb[k]; if (first && last / first > 1.5) failures.push(`pid ${k} working set grew ${first} -> ${last} MB (> +50%)`); }
  }
} else {
  for (const a of abuse) {
    console.log(a.name, JSON.stringify(a.codes));
    const n = Object.values(a.codes).reduce((x, y) => x + y, 0);
    const bad = Object.entries(a.codes).filter(([c]) => c === "0" || +c >= 500).reduce((x, [, y]) => x + y, 0);
    if (bad) failures.push(`${a.name}: ${bad}/${n} responses were 5xx or network errors`);
    if (!a.codes[429]) failures.push(`${a.name}: never got 429 (no limit hit)`);
  }
}
const shed = { total: shed503.total, withoutRetryAfter: shed503.noRetryAfter, retryAfterValues: [...shed503.retryAfter] };
console.log(`503 responses: ${shed.total}, without Retry-After: ${shed.withoutRetryAfter}, values: ${shed.retryAfterValues.join(",") || "-"}`);
if (shed.withoutRetryAfter > 0) failures.push(`${shed.withoutRetryAfter} of ${shed.total} 503 responses had no Retry-After header`);
const report = { scenario, meta, rows, timeline, abuse, memSamples, failures, shed503: shed };
if (process.env.KB_OUT) writeFileSync(process.env.KB_OUT, JSON.stringify(report, null, 2));
console.log(failures.length ? `FAIL:\n - ${failures.join("\n - ")}` : "PASS");
process.exit(failures.length ? 1 : 0);
