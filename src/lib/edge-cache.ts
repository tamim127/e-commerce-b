/*
 * Edge/CDN cache policy for storefront HTML (capacity work, 2026-12-24). Single source of truth:
 *  - next.config.ts builds its `headers()` rules from PUBLIC_SOURCES / PUBLIC_HEADER_CONDITIONS;
 *  - scripts/web-cluster.mjs (the container entrypoint) and its in-process micro-cache mirror decideCache();
 *  - tests/edge-cache.test.ts proves the policy and tests/cache-safety.mjs proves it against a running server.
 *
 * Rules
 *  - PUBLIC (same HTML for every visitor): anonymous GET/HEAD of the routes in PUBLIC_SOURCES, with NO session or cart
 *    cookie and NOT a Next client-navigation request (rsc header). Header: `public, s-maxage=120, stale-while-revalidate=600`.
 *  - Everything else is PRIVATE and keeps Next's `private, no-cache, no-store, max-age=0, must-revalidate`
 *    (account, cart, checkout, orders, invoice, login, register, track-order, wishlist, password flows, search, admin, /api/*).
 *    The API (NestJS) sends `Cache-Control: no-store` on every route that does not declare its own public cache header.
 *  - The personalised header (cart count, wishlist, login state) is rendered client-side
 *    (src/components/layout/header-actions.tsx) and is never part of the cached HTML.
 *
 * Why next.config `headers()` and not src/proxy.ts: the proxy request does not expose the `rsc` flight header (Next strips
 * it), so it cannot tell an RSC/prefetch request from a document request. `headers()` rules are matched on the original
 * request and support `missing` conditions.
 */

/** Cache-Control for anonymous public HTML. 2 min fresh at the edge, then up to 10 min stale-while-revalidate. */
export const PUBLIC_HTML_CACHE_CONTROL = "public, s-maxage=120, stale-while-revalidate=600";
export const PRIVATE_CACHE_CONTROL = "private, no-store";

/** Cookies that make a response potentially personal. Presence of either one means: never cacheable. */
export const SESSION_COOKIE_NAMES = ["kb_session", "kb_cart"] as const;

/** next.config `source` patterns (path-to-regexp). One slug segment each, so /product/a/b is not public. */
export const PUBLIC_SOURCES = ["/", "/categories", "/about", "/contact", "/privacy-policy", "/return-policy", "/terms", "/category/:slug", "/product/:slug"] as const;

/** `missing` conditions of the public rule: any of these present means the rule does not apply. */
export const PUBLIC_HEADER_CONDITIONS: ReadonlyArray<{ type: "header" | "cookie"; key: string }> = [
  { type: "header", key: "rsc" },
  { type: "header", key: "next-router-prefetch" },
  { type: "header", key: "next-router-state-tree" },
  { type: "header", key: "authorization" },
  ...SESSION_COOKIE_NAMES.map((key) => ({ type: "cookie" as const, key })),
];

/** Route prefixes that are always private (documentation + test list; private is also the default). */
export const PRIVATE_PREFIXES = [
  "/admin",
  "/account",
  "/cart",
  "/checkout",
  "/invoice",
  "/login",
  "/register",
  "/track-order",
  "/wishlist",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/newsletter",
  "/search",
  "/gift-finder",
  "/api",
] as const;

/**
 * `source` patterns of the always-private storefront routes. Needed even though Next's default for a dynamic page is
 * private: with a live API most of these pages are static shells, and Next labels a static shell
 * `s-maxage=3600, stale-while-revalidate=82800`, which a CDN would happily cache (measured on the snapshot stack, with and
 * without a cookie). /api/v1/* and /media/* are NOT listed: they are proxied to the NestJS API, which sets its own header
 * (`no-store` by default, `public, max-age` only on catalogue GETs).
 */
export const PRIVATE_SOURCES = [
  ...PRIVATE_PREFIXES.filter((p) => p !== "/api").flatMap((p) => [p, `${p}/:path*`]),
  "/api/revalidate",
  "/api/search/:path*",
] as const;

/**
 * next.config.ts `headers()` entries for the public pages: first the public rule (applies only when none of the
 * PUBLIC_HEADER_CONDITIONS is present), then, for the same sources, an explicit `private, no-store` when a session or cart
 * cookie IS present. The second group matters: with a live API the rendered page is fully cached inside Next and Next itself
 * would label it `s-maxage=60, stale-while-revalidate=3540` for everybody, cookie or not.
 */
export function privateCacheHeaderRules() {
  return PRIVATE_SOURCES.map((source) => ({ source, headers: [{ key: "Cache-Control", value: PRIVATE_CACHE_CONTROL }] }));
}

export function publicCacheHeaderRules() {
  const publicRules = PUBLIC_SOURCES.map((source) => ({
    source,
    missing: PUBLIC_HEADER_CONDITIONS.map((c) => ({ ...c })),
    headers: [{ key: "Cache-Control", value: PUBLIC_HTML_CACHE_CONTROL }],
  }));
  const privateRules = PUBLIC_SOURCES.flatMap((source) =>
    SESSION_COOKIE_NAMES.map((name) => ({
      source,
      has: [{ type: "cookie" as const, key: name }],
      headers: [{ key: "Cache-Control", value: PRIVATE_CACHE_CONTROL }],
    })),
  );
  return [...publicRules, ...privateRules];
}

export function hasSessionCookie(cookieHeader: string | null | undefined): boolean {
  if (!cookieHeader) return false;
  return cookieHeader.split(";").some((part) => {
    const name = part.split("=")[0]?.trim();
    return SESSION_COOKIE_NAMES.includes(name as (typeof SESSION_COOKIE_NAMES)[number]);
  });
}

function isPublicPath(pathname: string): boolean {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  return PUBLIC_SOURCES.some((source) => {
    if (!source.includes(":")) return source === path;
    const prefix = source.slice(0, source.indexOf(":"));
    if (!path.startsWith(prefix)) return false;
    const slug = path.slice(prefix.length);
    return slug.length > 0 && !slug.includes("/");
  });
}

export interface CacheDecisionInput {
  method: string;
  pathname: string;
  cookie?: string | null;
  /** Names (lower case) of the request headers present. */
  headerNames?: Iterable<string>;
}

/** Mirror of the `headers()` rule: `public` only for anonymous GET/HEAD document requests of a public route. */
export function decideCache(input: CacheDecisionInput): "public" | "private" {
  const method = input.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD") return "private";
  const names = new Set([...(input.headerNames ?? [])].map((n) => n.toLowerCase()));
  for (const c of PUBLIC_HEADER_CONDITIONS) if (c.type === "header" && names.has(c.key)) return "private";
  if (hasSessionCookie(input.cookie)) return "private";
  return isPublicPath(input.pathname) ? "public" : "private";
}
