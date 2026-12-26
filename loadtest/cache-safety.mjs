#!/usr/bin/env node
/**
 * Cache-safety proof against a LOCAL snapshot stack (same host/port guard as kb-load.mjs).
 *
 *   KB_LOADTEST_ALLOW=1 KB_WEB_URL=http://127.0.0.1:3260 KB_API_URL=http://127.0.0.1:4160 \
 *   KB_LOGIN_EMAIL=customer@example.test KB_LOGIN_PASSWORD=<SEED_DEV_PASSWORD> node loadtest/cache-safety.mjs
 *
 * It logs in as a seeded customer, puts an item in the cart, then asserts:
 *  1. PUBLIC pages (home, categories, a category, a product, about, contact, policies):
 *       anonymous GET   -> 200, Cache-Control `public, s-maxage=<60..300>, stale-while-revalidate=<longer>`, no Set-Cookie,
 *                          no personal data (the customer's e-mail, name, user id, cart id, session cookie value)
 *       same GET with the customer's session + cart cookies -> NOT public (private, no-store)
 *       the anonymous HTML equals the HTML rendered for the logged-in customer byte for byte (nothing personal is rendered
 *       into the page: the header state is client-side)
 *       RSC / prefetch variants (rsc: 1) -> never `public`
 *  2. PRIVATE pages (cart, checkout, account*, login, register, track-order, wishlist, search, gift-finder, admin*, invoice, password flows),
 *       with and without a cookie: `no-store`, never `public`, no `s-maxage`.
 *  3. API routes (through the web origin rewrite and directly): auth/me, cart, orders, checkout, admin/*, auth/login -> no-store;
 *       public catalogue GETs may carry `public, max-age`.
 * Exit code 0 = all assertions hold, 1 = at least one failed (each failure is printed).
 */
import { createHash } from "node:crypto";

const PROTECTED_PORTS = new Set(["3000", "3390", "4000", "3209", "4109", "54329", "6379"]);
function guard(name, raw, required) {
  if (!raw) {
    if (required) die(`${name} is required`);
    return null;
  }
  const u = new URL(raw);
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (!["127.0.0.1", "localhost", "::1"].includes(host)) die(`${name}: refusing non-loopback host "${host}"`);
  if (!u.port || PROTECTED_PORTS.has(u.port)) die(`${name}: refusing port "${u.port || "(default)"}"`);
  return u.origin;
}
function die(msg) {
  console.error(`REFUSED: ${msg}`);
  process.exit(2);
}
if (process.env.KB_LOADTEST_ALLOW !== "1") die("set KB_LOADTEST_ALLOW=1 (local snapshot stack only)");
const WEB = guard("KB_WEB_URL", process.env.KB_WEB_URL, true);
const API = guard("KB_API_URL", process.env.KB_API_URL, false);
const EMAIL = process.env.KB_LOGIN_EMAIL;
const PASSWORD = process.env.KB_LOGIN_PASSWORD;
if (!EMAIL || !PASSWORD) die("KB_LOGIN_EMAIL / KB_LOGIN_PASSWORD (a seeded *@example.test customer) are required");

const failures = [];
let checks = 0;
const ok = (cond, msg) => {
  checks += 1;
  if (!cond) {
    failures.push(msg);
    console.log(`  FAIL ${msg}`);
  }
};

async function get(url, headers = {}, init = {}) {
  const res = await fetch(url, { redirect: "manual", headers: { accept: "text/html", ...headers }, ...init });
  const body = await res.text();
  return { status: res.status, headers: res.headers, body, setCookie: res.headers.getSetCookie?.() ?? [] };
}
/**
 * React/Next put a random 22-character key into the flight payload of every render (for example the metadata outlet), so two
 * renders of the same page for the same visitor are never byte-identical, and a cold render splits the inline flight data into
 * different script chunks than a warm one. Mask the keys and join the chunks; everything else must match.
 */
const mask = (html) => html.replace(/"\]\)<\/script><script>self\.__next_f\.push\(\[1,"/g, "").replace(/(\\*")[A-Za-z0-9_-]{22}(\\*")/g, "$1KEY$2");
const digest = (html) => createHash("sha256").update(mask(html)).digest("hex");

// ---------- log in, fill a cart ----------
const login = await fetch(`${WEB}/api/v1/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: WEB, "x-forwarded-for": "198.51.100.201" },
  body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
});
if (!login.ok) die(`login failed: ${login.status}`);
const jar = new Map();
for (const c of login.headers.getSetCookie()) {
  const [pair] = c.split(";");
  const i = pair.indexOf("=");
  jar.set(pair.slice(0, i), pair.slice(i + 1));
}
const sessionCookie = [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
ok(jar.has("kb_session"), "login sets kb_session");
const me = await (await fetch(`${WEB}/api/v1/auth/me`, { headers: { cookie: sessionCookie } })).json();
const products = (await (await fetch(`${WEB}/api/v1/products?pageSize=10&facets=false`)).json()).items ?? [];
const simple = products.find((p) => !p.variants?.length) ?? products[0];
const add = await fetch(`${WEB}/api/v1/cart/items`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: WEB, cookie: sessionCookie, "x-forwarded-for": "198.51.100.201" },
  body: JSON.stringify({ productId: simple.id, quantity: 1 }),
});
for (const c of add.headers.getSetCookie()) {
  const [pair] = c.split(";");
  const i = pair.indexOf("=");
  jar.set(pair.slice(0, i), pair.slice(i + 1));
}
// a guest cart cookie as well (what an anonymous shopper carries)
const guestAdd = await fetch(`${WEB}/api/v1/cart/items`, {
  method: "POST",
  headers: { "content-type": "application/json", origin: WEB, "x-forwarded-for": "198.51.100.202" },
  body: JSON.stringify({ productId: simple.id, quantity: 1 }),
});
const guestCookies = guestAdd.headers.getSetCookie().map((c) => c.split(";")[0]);
const bothCookies = `${sessionCookie}${guestCookies.length ? `; ${guestCookies.join("; ")}` : ""}`;
const personal = [EMAIL, me?.email, me?.fullName, me?.name, me?.id, jar.get("kb_session"), jar.get("kb_cart"), ...guestCookies.map((c) => c.split("=")[1])].filter((v) => typeof v === "string" && v.length >= 6);
console.log(`stack ok; customer ${me?.email ?? "?"}; personal markers: ${personal.length}; session cookie names: ${[...jar.keys()].join(",")}`);

// ---------- discover a category and a product slug ----------
const cats = await (await fetch(`${WEB}/api/v1/categories?flat=true`)).json();
const categorySlug = (Array.isArray(cats) ? cats : cats.items)?.[0]?.slug;
const productSlug = simple.slug;

const PUBLIC = ["/", "/categories", `/category/${categorySlug}`, `/product/${productSlug}`, "/about", "/contact", "/privacy-policy", "/return-policy", "/terms"];
const PRIVATE = [
  "/cart", "/checkout", "/checkout/success", "/account", "/account/orders", "/account/profile", "/account/addresses", "/account/coupons", "/account/stock-alerts",
  "/login", "/register", "/track-order", "/wishlist", "/search?q=shirt", "/gift-finder", "/forgot-password", "/reset-password", "/verify-email",
  "/newsletter/confirm", "/invoice", "/admin", "/admin/login", "/admin/orders", "/admin/products", "/admin/settings",
];

const SMAXAGE = /s-maxage=(\d+)/;
const SWR = /stale-while-revalidate=(\d+)/;
console.log("\n[1] public pages");
for (const path of PUBLIC) {
  // warm-up: the first requests after a start render cold (and each web worker warms its own in-memory cache), the cacheable steady state comes after
  for (let i = 0; i < 8; i += 1) await get(`${WEB}${path}`);
  const anon = await get(`${WEB}${path}`);
  const cc = anon.headers.get("cache-control") ?? "";
  const s = Number(cc.match(SMAXAGE)?.[1]);
  const w = Number(cc.match(SWR)?.[1]);
  ok(anon.status === 200, `${path}: anonymous status ${anon.status}`);
  ok(/^public,/.test(cc) && s >= 60 && s <= 300 && w > s, `${path}: anonymous Cache-Control "${cc}" (want public, s-maxage 60..300, longer swr)`);
  ok(anon.setCookie.length === 0, `${path}: anonymous response sets a cookie: ${anon.setCookie.join(" | ")}`);
  ok(!/private|no-store|no-cache/.test(cc), `${path}: public response also says private/no-store: ${cc}`);
  for (const marker of personal) ok(!anon.body.includes(marker), `${path}: anonymous HTML contains personal marker "${marker.slice(0, 4)}..."`);
  const mine = await get(`${WEB}${path}`, { cookie: bothCookies });
  const cc2 = mine.headers.get("cache-control") ?? "";
  ok(/no-store/.test(cc2) && !/public|s-maxage/.test(cc2), `${path}: with session cookies Cache-Control "${cc2}" must be private/no-store`);
  ok(mine.setCookie.length === 0, `${path}: logged-in response sets a cookie`);
  const sameBytes = digest(anon.body) === digest(mine.body);
  ok(sameBytes, `${path}: HTML differs between anonymous (${anon.body.length} B) and logged-in (${mine.body.length} B): something personal is server-rendered`);
  for (const marker of personal) ok(!mine.body.includes(marker), `${path}: logged-in HTML contains personal marker "${marker.slice(0, 4)}..."`);
  const justCart = await get(`${WEB}${path}`, { cookie: guestCookies.join("; ") });
  ok(!/public/.test(justCart.headers.get("cache-control") ?? ""), `${path}: kb_cart cookie only -> still public`);
  const rsc = await get(`${WEB}${path}`, { rsc: "1", "next-router-prefetch": "1" });
  ok(!/public/.test(rsc.headers.get("cache-control") ?? ""), `${path}: RSC/prefetch request labelled public`);
  console.log(`  ${path.padEnd(40)} anon: ${cc}  | cookie: ${cc2}  | identical HTML: ${sameBytes} (${anon.body.length} B)`);
}

console.log("\n[2] private pages (anonymous and with cookies): must be no-store");
for (const path of PRIVATE) {
  for (const [label, headers] of [["anon", {}], ["cookie", { cookie: bothCookies }]]) {
    const r = await get(`${WEB}${path}`, headers);
    const cc = r.headers.get("cache-control") ?? "";
    ok(/no-store/.test(cc) && !/public|s-maxage/.test(cc), `${path} (${label}): Cache-Control "${cc}" status ${r.status}`);
    ok(r.setCookie.length === 0 || label === "cookie", `${path} (${label}): sets cookie`);
  }
  console.log(`  ${path.padEnd(40)} ok`);
}

console.log("\n[3] API routes");
const apiBases = [`${WEB}/api/v1`, ...(API ? [`${API}/api/v1`] : [])];
const apiPrivate = [
  ["GET", "/auth/me"], ["GET", "/cart"], ["GET", "/orders"], ["GET", "/me/orders"], ["GET", "/wishlist"], ["GET", "/admin/products"], ["GET", "/admin/orders"], ["GET", "/admin/settings"],
  ["GET", "/admin/dashboard/summary"], ["GET", "/addresses"], ["POST", "/auth/login", { email: "nobody@example.test", password: "x" }], ["POST", "/checkout/quote", {}], ["POST", "/cart/items", {}],
  ["POST", "/orders/track", {}], ["GET", "/payments/methods"],
];
for (const base of apiBases) {
  for (const [method, path, body] of apiPrivate) {
    for (const [label, cookie] of [["anon", undefined], ["cookie", bothCookies]]) {
      const res = await fetch(`${base}${path}`, {
        method,
        headers: { accept: "application/json", origin: WEB, "x-forwarded-for": "198.51.100.203", ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
      await res.text();
      const cc = res.headers.get("cache-control") ?? "";
      if (res.status === 404 && /^\/(me\/orders|wishlist|addresses|payments\/methods|admin\/dashboard)/.test(path)) continue; // not a route of this API
      ok(/no-store/.test(cc) && !/public|s-maxage/.test(cc), `${base}${path} ${method} (${label}) -> ${res.status} Cache-Control "${cc}"`);
    }
  }
  const pub = await fetch(`${base}/categories`);
  await pub.text();
  ok(/public/.test(pub.headers.get("cache-control") ?? ""), `${base}/categories should stay public: ${pub.headers.get("cache-control")}`);
  console.log(`  ${base}: ${apiPrivate.length} private routes x 2 + public check done`);
}

console.log(`\n${checks} assertions, ${failures.length} failed`);
if (failures.length) {
  for (const f of failures) console.log(` - ${f}`);
  process.exit(1);
}
console.log("CACHE SAFETY: PASS");
