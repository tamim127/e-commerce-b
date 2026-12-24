import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";
import {
  decideCache,
  hasSessionCookie,
  PRIVATE_CACHE_CONTROL,
  PRIVATE_PREFIXES,
  PRIVATE_SOURCES,
  privateCacheHeaderRules,
  PUBLIC_HTML_CACHE_CONTROL,
  PUBLIC_SOURCES,
  publicCacheHeaderRules,
} from "@/lib/edge-cache";

describe("edge cache policy", () => {
  it("labels anonymous GET of the public routes public", () => {
    for (const path of ["/", "/categories", "/category/men", "/product/panjabi-01", "/about", "/contact", "/privacy-policy", "/return-policy", "/terms", "/category/men/"]) {
      expect(decideCache({ method: "GET", pathname: path }), path).toBe("public");
      expect(decideCache({ method: "HEAD", pathname: path }), path).toBe("public");
    }
  });

  it("never labels a request with a session or cart cookie, an RSC/prefetch/authorized request, or a non-GET public", () => {
    expect(decideCache({ method: "GET", pathname: "/", cookie: "kb_session=abc" })).toBe("private");
    expect(decideCache({ method: "GET", pathname: "/", cookie: "a=1; kb_cart=xyz; b=2" })).toBe("private");
    expect(decideCache({ method: "GET", pathname: "/", cookie: "analytics=1; theme=dark" })).toBe("public"); // unrelated cookies do not matter
    for (const header of ["rsc", "next-router-prefetch", "next-router-state-tree", "authorization"]) {
      expect(decideCache({ method: "GET", pathname: "/", headerNames: [header] }), header).toBe("private");
    }
    expect(decideCache({ method: "POST", pathname: "/" })).toBe("private");
    expect(hasSessionCookie("xkb_session=1")).toBe(false);
  });

  it("keeps every private route private", () => {
    for (const prefix of PRIVATE_PREFIXES) {
      for (const path of [prefix, `${prefix}/x`, `${prefix}/x/y`]) expect(decideCache({ method: "GET", pathname: path }), path).toBe("private");
    }
    expect(decideCache({ method: "GET", pathname: "/product/a/b" })).toBe("private"); // one slug segment only
    expect(decideCache({ method: "GET", pathname: "/product/" })).toBe("private");
    expect(decideCache({ method: "GET", pathname: "/admin/products" })).toBe("private");
  });

  it("no public source overlaps a private prefix", () => {
    for (const source of PUBLIC_SOURCES as readonly string[]) for (const prefix of PRIVATE_PREFIXES as readonly string[]) expect(source === prefix || source.startsWith(`${prefix}/`), `${source} vs ${prefix}`).toBe(false);
  });

  it("public max age is 60..300 s with a longer stale-while-revalidate", () => {
    const s = Number(/s-maxage=(\d+)/.exec(PUBLIC_HTML_CACHE_CONTROL)?.[1]);
    const w = Number(/stale-while-revalidate=(\d+)/.exec(PUBLIC_HTML_CACHE_CONTROL)?.[1]);
    expect(s).toBeGreaterThanOrEqual(60);
    expect(s).toBeLessThanOrEqual(300);
    expect(w).toBeGreaterThan(s);
    expect(PUBLIC_HTML_CACHE_CONTROL.startsWith("public,")).toBe(true);
    expect(PRIVATE_CACHE_CONTROL).toBe("private, no-store");
  });
});

describe("next.config headers() wiring", () => {
  it("emits the public rule only with the bypass conditions, and a private rule for each cookie", async () => {
    const rules = publicCacheHeaderRules();
    for (const source of PUBLIC_SOURCES) {
      const pub = rules.filter((r) => r.source === source && "missing" in r);
      expect(pub).toHaveLength(1);
      const missing = (pub[0] as { missing: { type: string; key: string }[] }).missing;
      for (const need of ["rsc", "next-router-prefetch", "kb_session", "kb_cart"]) expect(missing.some((m) => m.key === need), `${source} ${need}`).toBe(true);
      const priv = rules.filter((r) => r.source === source && "has" in r);
      expect(priv.map((r) => (r as { has: { key: string }[] }).has[0].key).sort()).toEqual(["kb_cart", "kb_session"]);
      for (const r of priv) expect(r.headers[0].value).toBe(PRIVATE_CACHE_CONTROL);
    }
    // the real config: the cache rules come after the catch-all, so they win, and nothing else sets a public Cache-Control
    const all = await nextConfig.headers!();
    const catchAll = all.findIndex((h) => h.source === "/:path*");
    expect(catchAll).toBe(0);
    const withCache = all.filter((h) => h.headers.some((x) => x.key.toLowerCase() === "cache-control"));
    expect(withCache.length).toBe(rules.length + privateCacheHeaderRules().length);
    expect(all.indexOf(withCache[0])).toBeGreaterThan(catchAll);
    // every private prefix has a no-store rule for itself and for everything below it
    for (const prefix of PRIVATE_PREFIXES.filter((p) => p !== "/api")) {
      expect(PRIVATE_SOURCES as readonly string[]).toContain(prefix);
      expect(PRIVATE_SOURCES as readonly string[]).toContain(`${prefix}/:path*`);
    }
    for (const h of withCache) {
      const value = h.headers.find((x) => x.key.toLowerCase() === "cache-control")!.value;
      if (value.startsWith("public")) expect(PUBLIC_SOURCES).toContain(h.source);
    }
  });
});
