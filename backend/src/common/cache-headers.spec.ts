import { defaultNoStoreMiddleware, invalidatePublicCacheOnAdminWrite, isAdminWrite } from "./cache-headers";
import { PublicCacheService } from "./public-cache.service";

describe("cache headers", () => {
  it("sets no-store by default", () => {
    const res = { setHeader: jest.fn() };
    const next = jest.fn();
    defaultNoStoreMiddleware({} as never, res as never, next);
    expect(res.setHeader).toHaveBeenCalledWith("Cache-Control", "no-store");
    expect(next).toHaveBeenCalled();
  });

  it("recognises admin writes only", () => {
    expect(isAdminWrite("PATCH", "/api/v1/admin/products/1")).toBe(true);
    expect(isAdminWrite("POST", "/api/v1/admin/settings")).toBe(true);
    expect(isAdminWrite("GET", "/api/v1/admin/products")).toBe(false);
    expect(isAdminWrite("POST", "/api/v1/cart/items")).toBe(false);
    expect(isAdminWrite("PUT", "/api/v1/adminx/foo")).toBe(false);
  });

  it("drops the public cache after a successful admin write, not after a failed one", async () => {
    const cache = new PublicCacheService();
    const mw = invalidatePublicCacheOnAdminWrite(cache);
    const run = async (status: number) => {
      await cache.wrap("k", ["catalog"], 10_000, async () => 1);
      let onFinish: () => void = () => undefined;
      const res = { statusCode: status, once: (_: string, fn: () => void) => (onFinish = fn) };
      mw({ method: "PUT", path: "/api/v1/admin/products/9" } as never, res as never, () => undefined);
      onFinish();
      return cache.stats().entries;
    };
    expect(await run(400)).toBe(1);
    expect(await run(200)).toBe(0);
  });
});
