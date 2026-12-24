/* eslint-disable @typescript-eslint/no-require-imports -- plain CommonJS preload (node --require), not bundled */
// In-process micro-cache for ANONYMOUS public storefront pages. Loaded into every web worker with `node --require`
// (scripts/web-cluster.mjs). Plain CommonJS, no dependency.
//
// What it does: the first anonymous GET of a public page (home, category, product, about, ...) renders normally and the
// finished response is kept in memory for WEB_MICROCACHE_TTL_S seconds (default 30). Every later anonymous GET of the same
// page, from any visitor, is answered from memory (about 0.2 ms instead of 5 to 30 ms of React rendering plus gzip). Concurrent
// misses for one page are coalesced: one render, everybody gets it. This is the origin-side twin of the CDN rule in
// engineering/CLOUDFLARE_OWNER_CHECKLIST.md and protects the PC when Cloudflare misses or is bypassed.
//
// Anonymous means: no Cookie header naming kb_session or kb_cart. Only anonymous requests ever STORE an entry. A visitor
// who carries a session or cart cookie (every shopper with something in the cart) may be SERVED the stored anonymous copy of
// a public page, because those pages are byte-identical for everybody (nothing personal is server-rendered: the header state
// loads client-side; loadtest/cache-safety.mjs proves it) and the copy can only ever contain anonymous content. That reply is
// labelled `private, no-store`, so no shared cache downstream keeps it. On a miss a cookie holder is rendered normally and
// never stored, never coalesced.
//
// What it will NEVER cache or serve from cache:
//   - any method but GET, an Authorization header, or any rsc / next-router-* header (client navigation and prefetch);
//   - a path that is not one of the public routes below (account, cart, checkout, orders, invoice, login, track, admin, /api ...);
//   - a query string with anything but the category listing parameters;
//   - a response that is not 200, has no `Cache-Control: public` (that header comes from next.config headers(), i.e. the
//     same policy as the CDN), sets a cookie, or is larger than WEB_MICROCACHE_MAX_ENTRY_KB (default 1536).
// The route list and the cookie names mirror src/lib/edge-cache.ts; tests/web-cluster.test.ts fails if they drift apart.
// Freshness: an entry is fresh for WEB_MICROCACHE_TTL_S, then served STALE for up to WEB_MICROCACHE_STALE_S (default 300) while
// ONE background request (loopback, marked with a per-process secret) re-renders it, so after the very first render of a page
// no visitor waits for a render. Invalidation: POST /api/revalidate (called by the API after admin writes) calls
// globalThis.__kbMicroCacheClear in every worker: all entries become stale at once and are refreshed on their next visit.
"use strict";

const crypto = require("node:crypto");
const http = require("node:http");

const TTL_MS = Math.max(1, Number(process.env.WEB_MICROCACHE_TTL_S || 30)) * 1000;
const STALE_MS = Math.max(0, Number(process.env.WEB_MICROCACHE_STALE_S || 300)) * 1000;
const MAX_ENTRIES = Math.max(1, Number(process.env.WEB_MICROCACHE_MAX_ENTRIES || 400));
const MAX_BYTES = Math.max(1, Number(process.env.WEB_MICROCACHE_MAX_MB || 48)) * 1024 * 1024;
const MAX_ENTRY_BYTES = Math.max(1, Number(process.env.WEB_MICROCACHE_MAX_ENTRY_KB || 1536)) * 1024;
/** Secret of this process: marks the cache's own background refresh request (never accepted from outside as anything but a normal request). */
const REFRESH_TOKEN = crypto.randomBytes(16).toString("hex");
const ENABLED = process.env.WEB_MICROCACHE !== "0" && process.env.WEB_MICROCACHE !== "off";

const SESSION_COOKIES = ["kb_session", "kb_cart"];
const BYPASS_HEADERS = ["rsc", "next-router-prefetch", "next-router-state-tree", "next-router-segment-prefetch", "authorization"];
const PUBLIC_EXACT = new Set(["/", "/categories", "/about", "/contact", "/privacy-policy", "/return-policy", "/terms"]);
const PUBLIC_SLUG_PREFIXES = ["/category/", "/product/"];
const LISTING_PARAMS = new Set(["sort", "page", "brand", "minPrice", "maxPrice", "minRating"]);
const MAX_QUERY_LENGTH = 200;

function hasSessionCookie(cookie) {
  if (!cookie) return false;
  return cookie.split(";").some((part) => SESSION_COOKIES.includes(part.split("=")[0].trim()));
}

function isPublicPath(pathname) {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  if (PUBLIC_EXACT.has(path)) return true;
  return PUBLIC_SLUG_PREFIXES.some((prefix) => {
    if (!path.startsWith(prefix)) return false;
    const slug = path.slice(prefix.length);
    return slug.length > 0 && !slug.includes("/");
  });
}

function isAllowedQuery(search) {
  if (!search || search === "?") return true;
  if (search.length > MAX_QUERY_LENGTH) return false;
  for (const key of new URLSearchParams(search).keys()) {
    if (!LISTING_PARAMS.has(key) && !key.startsWith("attr_")) return false;
  }
  return true;
}

/** `{ key, anon }` for a request the cache may serve, or null when the request must go to Next untouched. */
function classify(req) {
  if (req.method !== "GET") return null;
  const h = req.headers;
  const anon = !hasSessionCookie(h.cookie);
  for (const name of BYPASS_HEADERS) if (h[name] !== undefined) return null;
  const url = req.url || "/";
  const q = url.indexOf("?");
  const rawPath = q === -1 ? url : url.slice(0, q);
  const search = q === -1 ? "" : url.slice(q);
  let pathname;
  try {
    pathname = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (!isPublicPath(pathname) || !isAllowedQuery(search)) return null;
  const ae = String(h["accept-encoding"] || "").toLowerCase();
  const enc = ["br", "gzip", "deflate"].filter((e) => new RegExp(`(^|[\\s,])${e}(\\s*;|\\s*,|$)`).test(ae)).join("+") || "identity";
  // Host is part of the key: the HTML embeds absolute URLs derived from the site URL only, but a different Host must not share entries.
  return { key: `${rawPath}${search}|${enc}|${h.host || ""}`, anon };
}

/** Cache key of an ANONYMOUS eligible request (null otherwise); kept for tests and callers that only care about storing. */
function keyFor(req) {
  const c = classify(req);
  return c && c.anon ? c.key : null;
}

const store = new Map(); // key -> { status, headers, body, expiresAt, staleUntil, size }
const refreshing = new Set();
let bytes = 0;
const inflight = new Map(); // key -> Promise<entry|null>
const stats = { hits: 0, stale: 0, misses: 0, stored: 0, skipped: 0, coalesced: 0, cleared: 0 };
let generation = 0;

function drop(key) {
  const e = store.get(key);
  if (!e) return;
  bytes -= e.size;
  store.delete(key);
}
function put(key, entry) {
  drop(key);
  store.set(key, entry);
  bytes += entry.size;
  while (store.size > MAX_ENTRIES || bytes > MAX_BYTES) {
    const oldest = store.keys().next().value;
    if (oldest === undefined) break;
    drop(oldest);
  }
}
/** Marks every entry stale (served once more while it is re-rendered); loads that started earlier can no longer store. */
function clear() {
  generation += 1;
  stats.cleared += 1;
  inflight.clear();
  for (const e of store.values()) e.expiresAt = 0;
}
globalThis.__kbMicroCacheClear = clear;
globalThis.__kbMicroCacheStats = () => ({ ...stats, entries: store.size, bytes });

const HOP_BY_HOP = new Set(["connection", "keep-alive", "transfer-encoding", "content-length", "date", "set-cookie", "upgrade", "proxy-connection"]);

function serve(res, entry, state, anon = true) {
  const headers = {};
  for (const [k, v] of Object.entries(entry.headers)) if (!HOP_BY_HOP.has(k.toLowerCase())) headers[k] = v;
  if (!anon) headers["cache-control"] = "private, no-store"; // a cookie holder's copy must not be kept by a shared cache
  headers["content-length"] = String(entry.body.length);
  headers["x-kb-cache"] = state;
  res.writeHead(entry.status, headers);
  res.end(entry.body);
}

/** Runs the real handler and records the finished response when it is cacheable. Resolves to the entry or null. */
function renderAndCapture(listener, req, res, key) {
  return new Promise((resolve) => {
    const startedAt = generation;
    const chunks = [];
    let size = 0;
    let tooBig = false;
    const write = res.write.bind(res);
    const end = res.end.bind(res);
    const keep = (chunk, encoding) => {
      if (chunk === undefined || chunk === null || typeof chunk === "function") return;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === "string" ? encoding : "utf8");
      size += buf.length;
      if (size > MAX_ENTRY_BYTES) tooBig = true;
      else chunks.push(buf);
    };
    res.write = (chunk, encoding, cb) => {
      keep(chunk, encoding);
      return write(chunk, encoding, cb);
    };
    res.end = (chunk, encoding, cb) => {
      keep(chunk, encoding);
      const result = end(chunk, encoding, cb);
      try {
        const headers = res.getHeaders();
        const cc = String(headers["cache-control"] || "");
        const eligible =
          res.statusCode === 200 && !tooBig && startedAt === generation && /^public\b/.test(cc) && !headers["set-cookie"] && size > 0;
        if (eligible) {
          const now = Date.now();
          const entry = { status: 200, headers, body: Buffer.concat(chunks), expiresAt: now + TTL_MS, staleUntil: now + TTL_MS + STALE_MS, size };
          put(key, entry);
          stats.stored += 1;
          resolve(entry);
          return result;
        }
      } catch {
        // never let the cache break a response
      }
      stats.skipped += 1;
      resolve(null);
      return result;
    };
    res.once("close", () => resolve(null));
    try {
      const out = listener(req, res);
      if (out && typeof out.catch === "function") out.catch(() => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

/** Re-renders one page through this worker's own port so the stale copy is replaced; the answer itself is discarded. */
function refresh(req, key) {
  if (refreshing.has(key)) return;
  refreshing.add(key);
  const done = () => refreshing.delete(key);
  const headers = { host: req.headers.host, "accept-encoding": req.headers["accept-encoding"] || "", accept: "text/html", "user-agent": "kb-microcache-refresh", "x-kb-refresh": REFRESH_TOKEN };
  try {
    const r = http.get({ host: "127.0.0.1", port: Number(process.env.PORT), path: req.url, headers, agent: false, timeout: 30_000 }, (res) => {
      res.resume();
      res.on("end", done);
      res.on("error", done);
    });
    r.on("error", done);
    r.on("timeout", () => {
      r.destroy();
      done();
    });
  } catch {
    done();
  }
}

function wrap(listener) {
  return function microCacheListener(req, res) {
    if (!ENABLED) return listener(req, res);
    const c = classify(req);
    if (c === null) return listener(req, res);
    const { key, anon } = c;
    const isRefresh = req.headers["x-kb-refresh"] === REFRESH_TOKEN;
    const hit = store.get(key);
    if (hit && !isRefresh) {
      const now = Date.now();
      if (hit.expiresAt > now) {
        stats.hits += 1;
        return serve(res, hit, "HIT", anon);
      }
      if (hit.staleUntil > now) {
        stats.stale += 1;
        refresh(req, key);
        return serve(res, hit, "STALE", anon);
      }
      drop(key);
    }
    if (!anon) return listener(req, res); // never store, never coalesce a cookie holder's render
    const running = inflight.get(key);
    if (running) {
      stats.coalesced += 1;
      return running.then((entry) => (entry ? serve(res, entry, "COALESCED", true) : listener(req, res)));
    }
    stats.misses += 1;
    // The leader's own response is written by the real handler; followers wait for the captured copy.
    res.setHeader("x-kb-cache", "MISS");
    const flight = renderAndCapture(listener, req, res, key).finally(() => {
      if (inflight.get(key) === flight) inflight.delete(key);
    });
    inflight.set(key, flight);
    return undefined;
  };
}

if (ENABLED) {
  const original = http.createServer;
  http.createServer = function createServerWithMicroCache(...args) {
    const i = args.findIndex((a) => typeof a === "function");
    if (i !== -1) args[i] = wrap(args[i]);
    return original.apply(this, args);
  };
}

module.exports = { classify, keyFor, isPublicPath, isAllowedQuery, hasSessionCookie, LISTING_PARAMS, PUBLIC_EXACT, SESSION_COOKIES, BYPASS_HEADERS };
