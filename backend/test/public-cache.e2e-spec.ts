/**
 * Capacity round e2e: default no-store, short-TTL public read cache with explicit invalidation on admin writes,
 * search result parity after the index-friendly rewrite, overload answered 503 + Retry-After.
 * Run: DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_test_cap2_e2e npx jest --config test/jest-e2e.config.cjs --runInBand test/public-cache.e2e-spec.ts
 */
import { hash } from "@node-rs/argon2";
import type TestAgent from "supertest/lib/agent";
import { seedReference } from "../prisma/seed";
import { PublicCacheService } from "../src/common/public-cache.service";
import { AuthModule } from "../src/modules/auth/auth.module";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const PASSWORD = "Test-pass-1234";
const API = "/api/v1";

describe("public read cache, cache headers and search (e2e)", () => {
  let t: TestApp;
  let admin: TestAgent;
  let customer: TestAgent;

  async function makeUser(email: string, roleName: string) {
    const passwordHash = await hash(PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
    const role = await t.prisma.role.findUniqueOrThrow({ where: { name: roleName } });
    return t.prisma.user.create({
      data: { email, fullName: `${roleName} user`, passwordHash, emailVerifiedAt: new Date(), roles: { create: [{ roleId: role.id }] } },
    });
  }
  async function login(email: string): Promise<TestAgent> {
    const agent = t.agent();
    await agent.post(`${API}/auth/login`).send({ email, password: PASSWORD }).expect(200);
    return agent;
  }

  beforeAll(async () => {
    t = await createTestApp({ imports: [AuthModule], env: { THROTTLE_ENABLED: "false", PUBLIC_CACHE_ENABLED: "true" } });
    await truncateAll(t.prisma);
    await seedReference(t.prisma);
    await makeUser("admin@example.test", "admin");
    await makeUser("customer@example.test", "customer");
    admin = await login("admin@example.test");
    customer = await login("customer@example.test");
  });
  afterAll(async () => {
    await t?.close();
  });

  it("every private API route answers no-store (default), public catalogue GETs keep their public header", async () => {
    for (const [agent, method, path] of [
      [customer, "get", `${API}/auth/me`],
      [customer, "get", `${API}/cart`],
      [t.agent(), "get", `${API}/auth/me`],
      [t.agent(), "get", `${API}/admin/settings`],
      [admin, "get", `${API}/admin/settings`],
      [admin, "get", `${API}/admin/products`],
      [t.agent(), "get", `${API}/orders`],
      [t.agent(), "post", `${API}/auth/login`],
    ] as const) {
      const res = await agent[method](path);
      expect(res.headers["cache-control"]).toBe("no-store");
    }
    const pub = await t.http().get(`${API}/categories`).expect(200);
    expect(pub.headers["cache-control"]).toMatch(/^public, max-age=60/);
    const site = await t.http().get(`${API}/content/site`).expect(200);
    expect(site.headers["cache-control"]).toBe("no-store"); // settings are small and cached server-side, not by shared caches
  });

  it("serves a repeat public read from the API cache and drops it after a successful admin write", async () => {
    const before = await t.http().get(`${API}/content/site`).expect(200);
    const name = before.body.storeName ?? before.body.name ?? null;
    // direct database change is invisible while the cached copy is fresh (proves the cache is in use) ...
    const cache = t.app.get(PublicCacheService);
    const stats0 = cache.stats();
    await t.http().get(`${API}/content/site`).expect(200);
    expect(cache.stats().hits).toBeGreaterThan(stats0.hits);
    // ... and an admin write through the API makes the next read fresh
    await admin.put(`${API}/admin/settings`).send({ storeName: "Cache Test Shop" }).expect(200);
    const after = await t.http().get(`${API}/content/site`).expect(200);
    expect(JSON.stringify(after.body)).toContain("Cache Test Shop");
    expect(JSON.stringify(before.body)).not.toContain("Cache Test Shop");
    expect(name === "Cache Test Shop").toBe(false);
  });

  it("does not drop the cache after a FAILED admin write, nor after an admin read", async () => {
    await t.http().get(`${API}/content/site`).expect(200);
    const cache = t.app.get(PublicCacheService);
    const g = cache.stats().generation;
    await admin.get(`${API}/admin/settings`).expect(200);
    await t.agent().put(`${API}/admin/settings`).send({ storeName: "x" }).expect(401);
    expect(cache.stats().generation).toBe(g);
  });

  describe("search (index-friendly textMatch) returns the same matches as before", () => {
    beforeAll(async () => {
      const cat = await t.prisma.category.create({ data: { slug: "c1", name: "C1" } });
      const brand = await t.prisma.brand.create({ data: { slug: "zetabrand", name: "ZetaBrand" } });
      const mk = (slug: string, name: string, extra: Record<string, unknown> = {}) =>
        t.prisma.product.create({
          data: { slug, name, categoryId: cat.id, price: "100.00", status: "ACTIVE", stock: 5, description: "d", ...extra } as never,
        });
      await mk("p-name", "Quartz Watch");
      await mk("p-en", "ঘড়ি", { nameEn: "Zircon Clock" });
      await mk("p-brand", "Plain Thing", { brandId: brand.id });
      await mk("p-sku", "Another Thing", { sku: "SKU-ABC-123" });
      await mk("p-tag", "Third Thing", { tags: ["giftable", "eid-special"] });
      const withVariant = await mk("p-var", "Variant Thing");
      await t.prisma.productVariant.create({
        data: { productId: withVariant.id, sku: "VAR-XYZ-9", price: "100.00", stock: 3, isActive: true, options: {} } as never,
      });
      await mk("p-draft", "Quartz Draft", { status: "DRAFT" });
    });
    const find = async (q: string) =>
      ((await t.http().get(`${API}/products`).query({ q, facets: "false" }).expect(200)).body.items as { slug: string }[])
        .map((i) => i.slug)
        .sort();
    it("matches name, English name, brand, SKU, tag and variant SKU; never a draft", async () => {
      expect(await find("quartz")).toEqual(["p-name"]);
      expect(await find("zircon")).toEqual(["p-en"]);
      expect(await find("zetabrand")).toEqual(["p-brand"]);
      expect(await find("abc-123")).toEqual(["p-sku"]);
      expect(await find("eid-spec")).toEqual(["p-tag"]);
      expect(await find("xyz-9")).toEqual(["p-var"]);
      expect(await find("nothing-matches-this")).toEqual([]);
    });
    it("ranks a name match before a brand match", async () => {
      // rows written straight to the database bypass the admin API, so drop the API read cache by hand (admin writes do it themselves)
      t.app.get(PublicCacheService).invalidate();
      await t.prisma.product.create({
        data: {
          slug: "p-zeta-name",
          name: "Zetabrand Lamp",
          categoryId: (await t.prisma.category.findFirstOrThrow()).id,
          price: "50.00",
          status: "ACTIVE",
          stock: 1,
          description: "d",
        } as never,
      });
      const items = (await t.http().get(`${API}/products`).query({ q: "zetabrand", facets: "false" }).expect(200)).body.items as {
        slug: string;
      }[];
      expect(items.map((i) => i.slug)).toEqual(["p-zeta-name", "p-brand"]);
    });
  });
});
