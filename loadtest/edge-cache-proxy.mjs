#!/usr/bin/env node
/**
 * EMULATION of a CDN edge cache for load tests. This is NOT Cloudflare and proves nothing about Cloudflare itself: it only
 * shows how much of a test run reaches the origin when a shared cache obeys the origin's Cache-Control headers the way the
 * rule in engineering/CLOUDFLARE_OWNER_CHECKLIST.md tells Cloudflare to.
 *
 *   node loadtest/edge-cache-proxy.mjs --listen 3270 --origin http://127.0.0.1:3260
 *
 * Behaviour (deliberately close to "Cache Rule: eligible for cache, Edge TTL = use origin, bypass on session cookie"):
 *   - caches only GET responses with status 200 whose Cache-Control has `public` and `s-maxage=N`, no Set-Cookie
 *   - key = method + full URL (query string included, so `?_rsc=` variants stay separate) + Accept-Encoding bucket
 *   - BYPASS (straight to the origin, never stored, never served from cache) when the request has a `kb_session` or `kb_cart`
 *     cookie, an Authorization header, an `rsc` / `next-router-*` header, or a path under /admin /account /cart /checkout /api
 *     /invoice /login /register /track-order /wishlist
 *   - fresh for N seconds, then stale-while-revalidate: the stale copy is served at once and ONE background refresh runs
 *   - concurrent misses are coalesced into one origin request (Cloudflare "tiered/cache lock" behaves similarly)
 *   - adds `X-Edge-Cache: HIT | MISS | STALE | BYPASS`; counters at /__edge_stats (this path is answered locally)
 * Refuses anything but loopback origins and listen ports 3000/3390/4000.
 */
import http from "node:http";

const args = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : fallback;
};
const listenPort = Number(arg("listen", 3270));
const originUrl = new URL(arg("origin", "http://127.0.0.1:3260"));
if (!["127.0.0.1", "localhost", "::1"].includes(originUrl.hostname.replace(/^\[|\]$/g, ""))) {
  console.error("REFUSED: origin must be loopback");
  process.exit(2);
}
if (["3000", "3390", "4000"].includes(String(listenPort)) || ["3000", "3390", "4000"].includes(originUrl.port)) {
  console.error("REFUSED: protected port");
  process.exit(2);
}

const BYPASS_PATHS = /^\/(admin|account|cart|checkout|api|invoice|login|register|track-order|wishlist|forgot-password|reset-password|verify-email)(\/|$|\?)/;
const BYPASS_HEADERS = ["authorization", "rsc", "next-router-prefetch", "next-router-state-tree", "next-router-segment-prefetch"];
const agent = new http.Agent({ keepAlive: true, maxSockets: 256 });
const store = new Map(); // key -> { status, headers, body, freshUntil, staleUntil }
const inflight = new Map(); // key -> Promise<entry|null>
const stats = { hit: 0, miss: 0, stale: 0, bypass: 0, stored: 0, refreshes: 0, originRequests: 0 };

function hasSessionCookie(cookie) {
  return cookie ? cookie.split(";").some((p) => ["kb_session", "kb_cart"].includes(p.split("=")[0].trim())) : false;
}
function encodingBucket(ae = "") {
  const v = ae.toLowerCase();
  return ["br", "gzip", "deflate"].filter((e) => v.includes(e)).join("+") || "identity";
}
function parseCacheControl(cc = "") {
  const lower = cc.toLowerCase();
  if (!/(^|,\s*)public(\s*,|$)/.test(lower) || /no-store|private/.test(lower)) return null;
  const s = lower.match(/s-maxage=(\d+)/);
  if (!s) return null;
  const w = lower.match(/stale-while-revalidate=(\d+)/);
  return { maxAge: Number(s[1]), swr: w ? Number(w[1]) : 0 };
}

function fetchOrigin(req, key) {
  stats.originRequests += 1;
  return new Promise((resolve) => {
    const headers = { ...req.headers, host: originUrl.host };
    const up = http.request({ host: originUrl.hostname, port: originUrl.port, method: req.method, path: req.url, headers, agent }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        const body = Buffer.concat(chunks);
        const policy = res.statusCode === 200 && !res.headers["set-cookie"] ? parseCacheControl(res.headers["cache-control"]) : null;
        const entry = { status: res.statusCode, headers: res.headers, body, policy };
        if (policy && key) {
          store.set(key, { ...entry, freshUntil: Date.now() + policy.maxAge * 1000, staleUntil: Date.now() + (policy.maxAge + policy.swr) * 1000 });
          stats.stored += 1;
        }
        resolve(entry);
      });
    });
    up.on("error", () => resolve({ status: 502, headers: { "content-type": "text/plain" }, body: Buffer.from("bad gateway"), policy: null }));
    req.pipe(up);
  });
}

function send(res, entry, state) {
  const headers = { ...entry.headers, "x-edge-cache": state, "content-length": String(entry.body.length) };
  delete headers["transfer-encoding"];
  delete headers.connection;
  res.writeHead(entry.status, headers);
  res.end(entry.body);
}

const server = http.createServer((req, res) => {
  if (req.url === "/__edge_stats") {
    res.setHeader("content-type", "application/json");
    return res.end(JSON.stringify({ ...stats, entries: store.size, EMULATION: "not Cloudflare" }));
  }
  const bypass =
    req.method !== "GET" ||
    hasSessionCookie(req.headers.cookie) ||
    BYPASS_HEADERS.some((h) => req.headers[h] !== undefined) ||
    BYPASS_PATHS.test(req.url ?? "/");
  if (bypass) {
    stats.bypass += 1;
    fetchOrigin(req, null).then((entry) => send(res, entry, "BYPASS"));
    return;
  }
  const key = `${req.url}|${encodingBucket(req.headers["accept-encoding"])}`;
  const entry = store.get(key);
  const now = Date.now();
  if (entry && now < entry.freshUntil) {
    stats.hit += 1;
    return send(res, entry, "HIT");
  }
  if (entry && now < entry.staleUntil) {
    stats.stale += 1;
    if (!inflight.has(key)) {
      stats.refreshes += 1;
      const p = fetchOrigin(req, key).finally(() => inflight.delete(key));
      inflight.set(key, p);
    }
    return send(res, entry, "STALE");
  }
  stats.miss += 1;
  let p = inflight.get(key);
  if (!p) {
    p = fetchOrigin(req, key).finally(() => inflight.delete(key));
    inflight.set(key, p);
  }
  p.then((fresh) => send(res, fresh, "MISS"));
});
server.keepAliveTimeout = 65_000;
server.listen(listenPort, "127.0.0.1", () => console.log(`edge-cache EMULATION on 127.0.0.1:${listenPort} -> ${originUrl.origin} (not Cloudflare)`));
