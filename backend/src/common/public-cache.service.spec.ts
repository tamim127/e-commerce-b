import { AppError } from "./contracts";
import { isCachedPublicRead } from "./load-shed";
import { cacheKey, PublicCacheService } from "./public-cache.service";

describe("PublicCacheService", () => {
  let clock = 1000;
  const make = (opts = {}) => new PublicCacheService({ now: () => clock, ...opts });
  beforeEach(() => (clock = 1000));

  it("serves a hit without calling the loader again, and expires after the TTL", async () => {
    const cache = make();
    const loader = jest.fn().mockResolvedValue({ a: 1 });
    expect(await cache.wrap("k", ["catalog"], 100, loader)).toEqual({ a: 1 });
    expect(await cache.wrap("k", ["catalog"], 100, loader)).toEqual({ a: 1 });
    expect(loader).toHaveBeenCalledTimes(1);
    clock += 101;
    await cache.wrap("k", ["catalog"], 100, loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("single flight: 50 concurrent misses run the loader once", async () => {
    const cache = make();
    let calls = 0;
    const loader = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return "v";
    };
    const results = await Promise.all(Array.from({ length: 50 }, () => cache.wrap("k", [], 1000, loader)));
    expect(calls).toBe(1);
    expect(new Set(results)).toEqual(new Set(["v"]));
  });

  it("never caches a failure and lets every waiter see it", async () => {
    const cache = make();
    const loader = jest.fn().mockRejectedValueOnce(new Error("db down")).mockResolvedValue("ok");
    await expect(cache.wrap("k", [], 1000, loader)).rejects.toThrow("db down");
    expect(await cache.wrap("k", [], 1000, loader)).toBe("ok");
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it("invalidates by tag and entirely", async () => {
    const cache = make();
    await cache.wrap("a", ["catalog"], 1000, async () => 1);
    await cache.wrap("b", ["content"], 1000, async () => 2);
    expect(cache.invalidate(["catalog"])).toBe(1);
    const again = jest.fn().mockResolvedValue(9);
    expect(await cache.wrap("b", ["content"], 1000, again)).toBe(2); // untouched
    expect(await cache.wrap("a", ["catalog"], 1000, again)).toBe(9); // reloaded
    expect(cache.invalidate()).toBe(2);
    expect(cache.stats().entries).toBe(0);
  });

  it("a load that started before an invalidation does not store its stale result", async () => {
    const cache = make();
    let release: (v: string) => void = () => undefined;
    const slow = new Promise<string>((r) => (release = r));
    const first = cache.wrap("k", ["catalog"], 1000, () => slow);
    cache.invalidate(["catalog"]); // an admin write lands while the read is running
    release("old");
    expect(await first).toBe("old");
    const fresh = jest.fn().mockResolvedValue("new");
    expect(await cache.wrap("k", ["catalog"], 1000, fresh)).toBe("new");
    expect(fresh).toHaveBeenCalledTimes(1);
  });

  it("is bounded by entries and bytes", async () => {
    const cache = make({ maxEntries: 3 });
    for (let i = 0; i < 10; i += 1) await cache.wrap(`k${i}`, [], 1000, async () => i);
    expect(cache.stats().entries).toBe(3);
    const small = make({ maxBytes: 100 });
    await small.wrap("big", [], 1000, async () => "x".repeat(500)); // larger than a quarter of the budget: not stored
    expect(small.stats().entries).toBe(0);
  });

  it("builds stable keys independent of property order and refuses oversized ones", () => {
    expect(cacheKey("p", { b: 1, a: [2, 1], c: undefined })).toBe(cacheKey("p", { a: [2, 1], b: 1 }));
    expect(cacheKey("p", { q: "x".repeat(1000) })).toBeNull();
  });

  it("sheds only MISSES while the guard says the database queue is deep; hits and joins keep working", async () => {
    const cache = make();
    await cache.wrap("hot", [], 1000, async () => "v");
    let deep = true;
    cache.setShedGuard(() => deep);
    expect(await cache.wrap("hot", [], 1000, async () => "never")).toBe("v"); // hit: no database, never shed
    await expect(cache.wrap("cold", [], 1000, async () => "x")).rejects.toMatchObject({ status: 503 });
    await expect(cache.wrap("cold", [], 1000, async () => "x")).rejects.toBeInstanceOf(AppError);
    expect(cache.stats().shed).toBe(2);
    deep = false;
    expect(await cache.wrap("cold", [], 1000, async () => "x")).toBe("x");
  });
});

describe("isCachedPublicRead", () => {
  it("exempts the cached catalogue GETs from the shed middleware, nothing else", () => {
    const yes = [
      "/api/v1/products",
      "/api/v1/products/slugs",
      "/api/v1/products/a-b",
      "/api/v1/products/a/related",
      "/api/v1/products/a/reviews",
      "/api/v1/categories",
      "/api/v1/categories/x",
      "/api/v1/brands",
      "/api/v1/search/suggestions",
      "/api/v1/content/home",
      "/api/v1/content/site",
      "/api/v1/content/pages/privacy",
      "/api/v1/campaigns/active",
      "/api/v1/deals/today",
    ];
    expect(yes.filter((p) => !isCachedPublicRead("GET", p))).toEqual([]);
    const no = [
      "/api/v1/cart",
      "/api/v1/orders",
      "/api/v1/admin/products",
      "/api/v1/auth/login",
      "/api/v1/checkout/quote",
      "/api/v1/productsx",
      "/api/v1/content/pages/a/b",
    ];
    expect(no.filter((p) => isCachedPublicRead("GET", p))).toEqual([]);
    expect(isCachedPublicRead("POST", "/api/v1/products")).toBe(false);
    expect(isCachedPublicRead(undefined, "/api/v1/products")).toBe(false);
  });
});
