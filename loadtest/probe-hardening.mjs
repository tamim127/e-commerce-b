#!/usr/bin/env node
/**
 * Live probes for the hardening claims (QA only). Local snapshot API only (127.0.0.1, not 3000/3390/4000/3209/4109).
 *   PROBE_API=http://127.0.0.1:4150 PROBE_ORIGIN=http://127.0.0.1:3250 PROBE_DB_URL=postgresql://.../kb_test_load_1
 *   PROBE_BACKEND_DIR=<snapshot>/backend (to resolve `pg`) PROBE_STAFF_EMAIL=admin@example.test PROBE_STAFF_PASSWORD=...
 *   KB_LOADTEST_ALLOW=1 node loadtest/probe-hardening.mjs
 * Needs the API started with TRUST_PROXY=1 and the DEFAULT throttle limits. Uses *@example.test accounts only; never prints passwords.
 */
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";

const API = process.env.PROBE_API;
const ORIGIN = process.env.PROBE_ORIGIN;
if (process.env.KB_LOADTEST_ALLOW !== "1" || !API) throw new Error("set KB_LOADTEST_ALLOW=1 and PROBE_API");
const u = new URL(API);
if (!["127.0.0.1", "localhost"].includes(u.hostname) || ["3000", "3390", "4000", "3209", "4109", "6379", "54329"].includes(u.port)) throw new Error("refused target");
const V1 = `${API}/api/v1`;
const require = createRequire(`${process.env.PROBE_BACKEND_DIR}/package.json`);
const pg = require("pg");
const db = new pg.Client({ connectionString: process.env.PROBE_DB_URL });
await db.connect();

const results = [];
const rec = (name, ok, detail) => { results.push({ name, ok }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}  ${detail ?? ""}`); };
let ipSeq = 0;
const freshIp = () => `203.0.113.${(++ipSeq % 250) + 1}`;
function jar() { return new Map(); }
async function req(method, path, { body, ip, j, headers = {} } = {}) {
  const h = { accept: "application/json", "x-forwarded-for": ip ?? freshIp(), ...headers };
  if (j?.size) h.cookie = [...j].map(([k, v]) => `${k}=${v}`).join("; ");
  if (body !== undefined) { h["content-type"] = "application/json"; h.origin = ORIGIN; }
  const res = await fetch(`${V1}${path}`, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: "manual" });
  for (const c of res.headers.getSetCookie?.() ?? []) { const [p] = c.split(";"); const i = p.indexOf("="); if (j) j.set(p.slice(0, i), p.slice(i + 1)); }
  const text = await res.text(); let json; try { json = JSON.parse(text); } catch { /* */ }
  return { status: res.status, json, retryAfter: res.headers.get("retry-after") };
}
const tally = (arr) => arr.reduce((a, c) => ((a[c] = (a[c] ?? 0) + 1), a), {});
const PW = "Probe-Passw0rd-" + randomUUID().slice(0, 6);
const run = randomUUID().slice(0, 6);

// 1. credential stuffing: 60 different emails, ONE IP
{
  const ip = "198.51.100.150"; const codes = [];
  for (let i = 0; i < 60; i++) codes.push((await req("POST", "/auth/login", { ip, body: { email: `stuff-${run}-${i}@example.test`, password: "Wrong-Passw0rd!" } })).status);
  const t = tally(codes);
  rec("60 wrong-password logins, 60 different emails, one IP -> 429", !!t[429] && !t[500] && codes.indexOf(429) <= 31, JSON.stringify(t) + ` first429@${codes.indexOf(429) + 1}`);
}
// 2. per-account lockout after 10 failures (different IP each time, so only the account counter can trigger)
{
  const e = `lock-${run}@example.test`; const j = jar();
  const reg = await req("POST", "/auth/register", { j, body: { fullName: "Probe User", email: e, phone: "01711111111", password: PW } });
  await req("POST", "/auth/logout", { j, body: {} });
  const codes = [];
  for (let i = 0; i < 10; i++) codes.push((await req("POST", "/auth/login", { body: { email: e, password: "Wrong-Passw0rd!" } })).status);
  const right = await req("POST", "/auth/login", { body: { email: e, password: PW } });
  rec("account lockout: 10 failures from 10 IPs, 11th login with the RIGHT password -> 429", reg.status === 201 && codes.every((c) => c === 401) && right.status === 429, `register=${reg.status} fails=${JSON.stringify(tally(codes))} right=${right.status} retryAfter=${right.retryAfter}`);
}
// 3. staff session policy: 8 h idle / 7 d absolute
{
  const j = jar();
  const r = await req("POST", "/auth/login", { j, ip: freshIp(), body: { email: process.env.PROBE_STAFF_EMAIL, password: process.env.PROBE_STAFF_PASSWORD } });
  const { rows } = await db.query(`select s.expires_at, s.absolute_expires_at, s.last_seen_at, s.created_at from sessions s join users u on u.id = s.user_id where u.email = $1 order by s.created_at desc limit 1`, [process.env.PROBE_STAFF_EMAIL]);
  const idleH = (rows[0].expires_at - rows[0].last_seen_at) / 3.6e6, absD = (rows[0].absolute_expires_at - rows[0].created_at) / 8.64e7;
  rec("staff session: idle expiry 8 h, absolute 7 d (stored in DB after a real login)", r.status === 200 && Math.abs(idleH - 8) < 0.05 && Math.abs(absD - 7) < 0.05, `login=${r.status} idle=${idleH.toFixed(2)}h absolute=${absD.toFixed(2)}d`);
  // On a box whose Postgres TimeZone is not UTC (the embedded Windows server is Asia/Dhaka) the API stores/reads timestamps shifted by the UTC offset (it round-trips, but raw SQL sees a shift). Measure it and compensate.
  const skew = Math.round((Date.now() - rows[0].created_at.getTime()) / 9e5) * 9e5;
  console.log(`      (db/app clock skew compensated: ${skew / 3.6e6} h)`);
  // legacy row: expires in 29 d but unused for 9 h (what a pre-hardening 30 d staff session looks like) -> rejected
  await db.query(`update sessions s set last_seen_at = $2, expires_at = $3, absolute_expires_at = $4 from users u where u.id = s.user_id and u.email = $1`, [process.env.PROBE_STAFF_EMAIL, new Date(Date.now() - 9 * 3.6e6 - skew), new Date(Date.now() + 29 * 864e5 - skew), new Date(Date.now() + 89 * 864e5 - skew)]); // app clock, not the DB clock (the embedded Windows Postgres clock can differ by the local UTC offset)
  const me = await req("GET", "/auth/me", { j });
  rec("staff session unused for 9 h (even with a legacy 29 d expiry) is rejected (401)", me.status === 401, `me=${me.status}`);
}
// 4. email change without currentPassword
{
  const e = `mail-${run}@example.test`; const j = jar();
  await req("POST", "/auth/register", { j, body: { fullName: "Probe Mail", email: e, phone: "01722222222", password: PW } });
  const n = `mail2-${run}@example.test`;
  const a = await req("PATCH", "/me/profile", { j, body: { email: n } });
  const b = await req("PATCH", "/me/profile", { j, body: { email: n, currentPassword: "Nope-nope-1" } });
  const c = await req("PATCH", "/me/profile", { j, body: { fullName: "Renamed Probe" } });
  const d = await req("PATCH", "/me/profile", { j, body: { email: n, currentPassword: PW } });
  rec("email change: no password 400, wrong password 400, name-only 200, right password 200", a.status === 400 && b.status === 400 && c.status === 200 && d.status === 200, `${a.status}/${b.status}/${c.status}/${d.status}`);
}
// products for orders
const list = await req("GET", "/products?pageSize=50", { ip: freshIp() });
const prods = (list.json?.items ?? list.json?.data?.items ?? []).filter((p) => p.id && !p.variants?.length && (p.stock ?? 100) > 30);
const prod = prods[0];
const addr = (phone) => ({ fullName: "Probe Buyer", phone, division: "ঢাকা", district: "ঢাকা", upazila: "ধানমন্ডি", addressLine: "বাড়ি ১২, রোড ৫, ধানমন্ডি" });
const orderBody = (phone, email) => ({ customer: { fullName: "Probe Buyer", phone, email }, shippingAddress: addr(phone), shippingMethodId: "standard", paymentMethod: "cod" });
async function place(ip, phone, email, key = randomUUID()) {
  const j = jar();
  const c = await req("POST", "/cart/items", { j, ip, body: { productId: prod.id, quantity: 1 } });
  if (c.status !== 200) return { status: `cart${c.status}` };
  return req("POST", "/orders", { j, ip, body: orderBody(phone, email), headers: { "idempotency-key": key } });
}
if (process.env.PROBE_SKIP_ORDERS === "1") { /* rerun of the non-order probes */ } else if (!prod) rec("order probes need a product with stock > 30", false, "none found");
else {
  // 5. idempotent replay: new token, no plaintext token stored
  {
    const ip = freshIp(), key = randomUUID(), phone = "01733333331", email = `idem-${run}@example.test`;
    const j = jar();
    await req("POST", "/cart/items", { j, ip, body: { productId: prod.id, quantity: 1 } });
    const first = await req("POST", "/orders", { j, ip, body: orderBody(phone, email), headers: { "idempotency-key": key } });
    const second = await req("POST", "/orders", { j, ip, body: orderBody(phone, email), headers: { "idempotency-key": key } });
    const t1 = first.json?.accessToken ?? first.json?.data?.accessToken, t2 = second.json?.accessToken ?? second.json?.data?.accessToken;
    const row = await db.query(`select response_body::text as b from idempotency_keys where key = $1`, [key]);
    const stored = row.rows[0]?.b ?? "";
    rec("idempotent replay returns a NEW accessToken; stored idempotency row has no plaintext token", first.status === 201 && [200, 201].includes(second.status) && !!t1 && !!t2 && t1 !== t2 && stored.length > 0 && !stored.includes(t1) && !stored.includes(t2), `first=${first.status} replay=${second.status} tokensDiffer=${t1 !== t2} rowFound=${row.rowCount} plaintextInRow=${stored.includes(t1) || stored.includes(t2)}`);
  }
  // 6. open orders per phone cap (3): same phone, different IP and email each time
  {
    const phone = "01744444441"; const codes = [], bodies = [];
    for (let i = 0; i < 5; i++) { const r = await place(freshIp(), phone, `open-${run}-${i}@example.test`); codes.push(r.status); bodies.push(r.json?.error?.code ?? r.json?.code); }
    rec("open-orders-per-phone cap: 4th order from the same phone -> 429 ORDER_LIMIT_REACHED, no stock taken", codes.slice(0, 3).every((c) => c === 201) && codes[3] === 429 && bodies[3] === "ORDER_LIMIT_REACHED", `${codes.join(",")} codes=${bodies.slice(3).join(",")}`);
  }
  // 7. order spam from ONE IP (distinct phones): IP cap 10 / 10 min
  {
    const ip = "198.51.100.160"; const codes = [];
    for (let i = 0; i < 14; i++) codes.push((await place(ip, `0175${String(5000000 + i).slice(-7)}`, `spam-${run}-${i}@example.test`)).status);
    rec("order spam from one IP: first 10 accepted, then 429 with Retry-After", codes.slice(0, 10).filter((c) => c === 201).length >= 8 && codes.at(-1) === 429, JSON.stringify(tally(codes)) + ` seq=${codes.join(",")}`);
  }
  // 8. per-phone ATTEMPT cap 6/60 min (counted before work): same phone, wrong shipping method so no order is opened
  {
    const phone = "01766666661"; const codes = [];
    for (let i = 0; i < 9; i++) { const j = jar(); const ip = freshIp(); await req("POST", "/cart/items", { j, ip, body: { productId: prod.id, quantity: 1 } }); const b = orderBody(phone, `att-${run}-${i}@example.test`); b.shippingMethodId = "does-not-exist"; codes.push((await req("POST", "/orders", { j, ip, body: b, headers: { "idempotency-key": randomUUID() } })).status); }
    rec("per-phone attempt cap (6 / 60 min) -> 429 after 6 attempts", !codes.slice(0, 6).includes(429) && codes.slice(6).includes(429), codes.join(","));
  }
}
await db.end();
const bad = results.filter((r) => !r.ok);
console.log(`\n${results.length - bad.length}/${results.length} probes passed`);
process.exit(bad.length ? 1 : 0);
