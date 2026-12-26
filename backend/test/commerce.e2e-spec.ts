/**
 * A04 commerce e2e: catalogue, admin CRUD + permissions, media, inventory, cart, coupons, wishlist, reviews, campaigns.
 * Run: DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a04 npx jest --config test/jest-e2e.config.cjs --runInBand test/commerce.e2e-spec.ts
 */
import { hash } from "@node-rs/argon2";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import type TestAgent from "supertest/lib/agent";
import { seedReference } from "../prisma/seed";
import { AuthModule } from "../src/modules/auth/auth.module";
import { InventoryService } from "../src/modules/inventory/inventory.service";
import { CouponService } from "../src/modules/promotions/coupon.service";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const PASSWORD = "Test-pass-1234";
const API = "/api/v1";
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]);
const mediaRoot = mkdtempSync(path.join(tmpdir(), "kb-a04-media-"));

let t: TestApp;
let admin: TestAgent;
let customer: TestAgent;
let customerId: string;
const ids: Record<string, string> = {};

async function makeUser(email: string, roleName: string, fullName = `${roleName} user`) {
  const passwordHash = await hash(PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
  const role = await t.prisma.role.findUniqueOrThrow({ where: { name: roleName } });
  return t.prisma.user.create({
    data: { email, fullName, passwordHash, emailVerifiedAt: new Date(), roles: { create: [{ roleId: role.id }] } },
  });
}
async function login(agent: TestAgent, email: string) {
  await agent.post(`${API}/auth/login`).send({ email, password: PASSWORD }).expect(200);
  return agent;
}

async function seedCatalogue() {
  const p = t.prisma;
  const fashion = await p.category.create({
    data: { slug: "fashion", name: "ফ্যাশন", nameEn: "Fashion", position: 1, filterableAttributes: ["fabric", "size"] },
  });
  const saree = await p.category.create({ data: { slug: "saree", name: "শাড়ি", nameEn: "Saree", parentId: fashion.id, position: 1 } });
  const electronics = await p.category.create({ data: { slug: "electronics", name: "ইলেকট্রনিক্স", position: 2 } });
  const aarong = await p.brand.create({ data: { slug: "aarong", name: "Aarong" } });
  const walton = await p.brand.create({ data: { slug: "walton", name: "Walton" } });
  Object.assign(ids, { fashion: fashion.id, saree: saree.id, electronics: electronics.id, aarong: aarong.id, walton: walton.id });

  const mk = (data: Record<string, unknown>) =>
    p.product.create({
      data: {
        description: "",
        status: "ACTIVE",
        publishedAt: new Date(),
        images: { create: [{ url: "/media/x.png", position: 0 }] },
        ...data,
      } as never,
    });
  const cotton = await mk({
    slug: "cotton-saree",
    name: "সুতি শাড়ি",
    nameEn: "Cotton Saree",
    categoryId: saree.id,
    brandId: aarong.id,
    price: "1200.00",
    stock: 5,
    tags: ["ঈদ"],
    ratingAvg: "4.50",
    reviewsCount: 10,
    soldCount: 3,
    attributes: { create: [{ key: "fabric", label: "কাপড়", value: "সুতি" }] },
  });
  const tshirt = await mk({
    slug: "t-shirt",
    name: "টি-শার্ট",
    categoryId: fashion.id,
    brandId: aarong.id,
    price: "500.00",
    variantOptions: [{ key: "size", label: "সাইজ", values: ["M", "L"] }],
    variants: {
      create: [
        { sku: "TS-M", options: { size: "M" }, price: "500.00", stock: 1, position: 0 },
        { sku: "TS-L", options: { size: "L" }, price: "550.00", stock: 0, position: 1 },
      ],
    },
    ratingAvg: "3.00",
    soldCount: 50,
  });
  const fridge = await mk({
    slug: "fridge",
    name: "ফ্রিজ",
    nameEn: "Refrigerator",
    categoryId: electronics.id,
    brandId: walton.id,
    price: "45000.00",
    stock: 2,
    ratingAvg: "4.90",
  });
  const draft = await mk({
    slug: "secret-draft",
    name: "খসড়া পণ্য",
    categoryId: electronics.id,
    price: "100.00",
    stock: 3,
    status: "DRAFT",
    publishedAt: null,
  });
  Object.assign(ids, { cotton: cotton.id, tshirt: tshirt.id, fridge: fridge.id, draft: draft.id });
  const v = await p.productVariant.findMany({ where: { productId: tshirt.id } });
  ids.tsM = v.find((x) => x.sku === "TS-M")!.id;
  ids.tsL = v.find((x) => x.sku === "TS-L")!.id;
}

beforeAll(async () => {
  t = await createTestApp({
    imports: [AuthModule],
    env: { MEDIA_ROOT: mediaRoot, THROTTLE_ENABLED: "false", RATE_LIMIT_ENABLED: "false" },
  });
  await truncateAll(t.prisma);
  await seedReference(t.prisma);
  await makeUser("admin@example.test", "admin");
  const c = await makeUser("customer@example.test", "customer", "রহিম ক্রেতা");
  customerId = c.id;
  await makeUser("other@example.test", "customer");
  admin = await login(t.agent(), "admin@example.test");
  customer = await login(t.agent(), "customer@example.test");
  await seedCatalogue();
});

afterAll(async () => {
  await t?.close();
  rmSync(mediaRoot, { recursive: true, force: true });
});

describe("public catalogue", () => {
  it("lists only published products with facets and pagination", async () => {
    const res = await t.http().get(`${API}/products?pageSize=2&sort=price-asc`).expect(200);
    expect(res.body.total).toBe(3);
    expect(res.body.items.map((p: { slug: string }) => p.slug)).toEqual(["t-shirt", "cotton-saree"]);
    expect(res.body.items[0]).toMatchObject({
      price: 500,
      brandName: "Aarong",
      stock: 1,
      inStock: true,
      variantOptions: [{ key: "size" }],
    });
    expect(res.body.facets.brands.map((b: { slug: string }) => b.slug).sort()).toEqual(["aarong", "walton"]);
    expect(res.body.facets.priceRange).toEqual({ min: 500, max: 45000 });
    const page2 = await t.http().get(`${API}/products?pageSize=2&page=2&sort=price-asc`).expect(200);
    expect(page2.body.items.map((p: { slug: string }) => p.slug)).toEqual(["fridge"]);
  });

  it("searches Bengali/English names, brand and tags; hides drafts", async () => {
    const bn = await t.http().get(`${API}/products`).query({ q: "শাড়ি" }).expect(200);
    expect(bn.body.items.map((p: { slug: string }) => p.slug)).toEqual(["cotton-saree"]);
    const en = await t.http().get(`${API}/products?q=refriger`).expect(200);
    expect(en.body.items[0].slug).toBe("fridge");
    const brand = await t.http().get(`${API}/products?q=aarong&sort=relevance`).expect(200);
    expect(brand.body.total).toBe(2);
    const tag = await t.http().get(`${API}/products`).query({ q: "ঈদ" }).expect(200);
    expect(tag.body.total).toBe(1);
    const draft = await t.http().get(`${API}/products?q=secret`).expect(200);
    expect(draft.body.total).toBe(0);
    await t.http().get(`${API}/products/secret-draft`).expect(404);
    const slugs = await t.http().get(`${API}/products/slugs`).expect(200);
    expect(slugs.body.items).toEqual(["cotton-saree", "fridge", "t-shirt"]);
  });

  it("filters by category (with descendants), brand, price, rating, stock and attributes", async () => {
    const cat = await t.http().get(`${API}/products?category=fashion`).expect(200);
    expect(cat.body.items.map((p: { slug: string }) => p.slug).sort()).toEqual(["cotton-saree", "t-shirt"]);
    expect(cat.body.facets.attributes.map((a: { key: string }) => a.key)).toEqual(["fabric", "size"]);
    expect((await t.http().get(`${API}/products?brand=walton`).expect(200)).body.total).toBe(1);
    expect((await t.http().get(`${API}/products?minPrice=1000&maxPrice=2000`).expect(200)).body.items[0].slug).toBe("cotton-saree");
    expect((await t.http().get(`${API}/products?minRating=4.6`).expect(200)).body.items[0].slug).toBe("fridge");
    expect((await t.http().get(`${API}/products?attr_size=L`).expect(200)).body.total).toBe(1);
    expect((await t.http().get(`${API}/products`).query({ attr_fabric: "সুতি" }).expect(200)).body.total).toBe(1);
    expect((await t.http().get(`${API}/products?category=nope`).expect(200)).body.total).toBe(0);
    const popular = await t.http().get(`${API}/products?sort=popular`).expect(200);
    expect(popular.body.items[0].slug).toBe("t-shirt");
    const bad = await t.http().get(`${API}/products?sort=evil&pageSize=1000`).expect(400);
    expect(bad.body.code).toBe("VALIDATION_FAILED");
  });

  it("serves detail, related, categories tree, brands and suggestions", async () => {
    const d = await t.http().get(`${API}/products/t-shirt`).expect(200);
    expect(d.body.variants).toHaveLength(2);
    const rel = await t.http().get(`${API}/products/cotton-saree/related`).expect(200);
    expect(rel.body.items.map((p: { slug: string }) => p.slug)).toEqual(["t-shirt"]);
    const tree = await t.http().get(`${API}/categories`).expect(200);
    const fashion = tree.body.items.find((c: { slug: string }) => c.slug === "fashion");
    expect(fashion.productCount).toBe(2);
    expect(fashion.children[0].slug).toBe("saree");
    const cat = await t.http().get(`${API}/categories/saree`).expect(200);
    expect(cat.body.breadcrumbs.map((c: { slug: string }) => c.slug)).toEqual(["fashion", "saree"]);
    expect((await t.http().get(`${API}/brands`).expect(200)).body.items).toHaveLength(2);
    const sug = await t.http().get(`${API}/search/suggestions`).query({ q: "শাড়ি" }).expect(200);
    expect(sug.body.products[0].slug).toBe("cotton-saree");
    expect(sug.body.categories[0].slug).toBe("saree");
  });
});

describe("admin catalogue", () => {
  it("requires a session (401) and permission (403)", async () => {
    const body = { slug: "x", name: "x", categoryId: ids.fashion, price: 10 };
    expect((await t.agent().post(`${API}/admin/products`).send(body).expect(401)).body.code).toBe("UNAUTHENTICATED");
    expect((await customer.post(`${API}/admin/products`).send(body).expect(403)).body.code).toBe("FORBIDDEN");
    await customer.get(`${API}/admin/inventory`).expect(403);
    await customer.get(`${API}/admin/reviews`).expect(403);
  });

  it("creates a product with variants, validates, publishes and audits", async () => {
    const bad = await admin
      .post(`${API}/admin/products`)
      .send({
        slug: "bad",
        name: "x",
        categoryId: ids.fashion,
        price: 10,
        variantOptions: [{ key: "size", label: "সাইজ", values: ["M"] }],
        variants: [{ sku: "B1", options: { size: "XL" }, price: 10 }],
      })
      .expect(400);
    expect(bad.body.fieldErrors["variants.0.options"]).toBeDefined();

    const created = await admin
      .post(`${API}/admin/products`)
      .send({
        slug: "panjabi",
        name: "পাঞ্জাবি",
        categoryId: ids.fashion,
        brandId: ids.aarong,
        price: 1,
        variantOptions: [{ key: "size", label: "সাইজ", values: ["M", "L"] }],
        variants: [
          { sku: "PJ-M", options: { size: "M" }, price: 1500, stock: 4 },
          { sku: "PJ-L", options: { size: "L" }, price: 1400, stock: 2 },
        ],
        attributes: [{ key: "fabric", label: "কাপড়", value: "সুতি" }],
      })
      .expect(201);
    expect(created.body).toMatchObject({ status: "DRAFT", price: 1400, stock: 6 });
    ids.panjabi = created.body.id;
    expect(await t.prisma.inventoryMovement.count({ where: { productId: created.body.id, reason: "INITIAL" } })).toBe(2);

    const dup = await admin
      .post(`${API}/admin/products`)
      .send({ slug: "panjabi", name: "x", categoryId: ids.fashion, price: 10 })
      .expect(409);
    expect(dup.body.fieldErrors.slug).toBeDefined();

    const noImage = await admin.post(`${API}/admin/products/${ids.panjabi}/publish`).expect(422);
    expect(noImage.body.fieldErrors.images).toBeDefined();
    await admin
      .patch(`${API}/admin/products/${ids.panjabi}`)
      .send({ images: [{ url: "/media/abc.png", alt: "পাঞ্জাবি" }] })
      .expect(200);
    const stockEdit = await admin
      .patch(`${API}/admin/products/${ids.panjabi}`)
      .send({ variants: [{ id: created.body.variants[0].id, sku: "PJ-M", options: { size: "M" }, price: 1500, stock: 99 }] })
      .expect(400);
    expect(stockEdit.body.fieldErrors["variants.0.stock"]).toBeDefined();
    await admin.post(`${API}/admin/products/${ids.panjabi}/publish`).expect(200);
    await t.http().get(`${API}/products/panjabi`).expect(200);
    expect(
      await t.prisma.auditLog.count({
        where: { entityId: ids.panjabi, action: { in: ["product.create", "product.update", "product.publish"] } },
      }),
    ).toBe(3);

    await admin.post(`${API}/admin/products/${ids.panjabi}/unpublish`).expect(200);
    await t.http().get(`${API}/products/panjabi`).expect(404);
    await admin.delete(`${API}/admin/products/${ids.panjabi}`).expect(204);
    expect((await admin.get(`${API}/admin/products?deleted=true`).expect(200)).body.total).toBe(1);
  });

  it("rejects category cycles and deleting non-empty categories", async () => {
    const cyc = await admin.patch(`${API}/admin/categories/${ids.fashion}`).send({ parentId: ids.saree }).expect(400);
    expect(cyc.body.fieldErrors.parentId).toBeDefined();
    await admin.delete(`${API}/admin/categories/${ids.fashion}`).expect(409);
    const c = await admin.post(`${API}/admin/categories`).send({ slug: "toys", name: "খেলনা", parentId: ids.electronics }).expect(201);
    await admin.delete(`${API}/admin/categories/${c.body.id}`).expect(204);
    const b = await admin.post(`${API}/admin/brands`).send({ slug: "rfl", name: "RFL" }).expect(201);
    await admin.post(`${API}/admin/brands`).send({ slug: "rfl", name: "RFL" }).expect(409);
    await admin.delete(`${API}/admin/brands/${b.body.id}`).expect(204);
  });
});

describe("media", () => {
  it("uploads an image by magic bytes and serves it with caching headers", async () => {
    const up = await admin.post(`${API}/admin/media`).attach("file", PNG, { filename: "photo.jpg", contentType: "image/jpeg" }).expect(201);
    expect(up.body.url).toMatch(/^\/media\/[a-f0-9]{32}\.png$/);
    const res = await t.http().get(up.body.url).expect(200);
    expect(res.headers["content-type"]).toBe("image/png");
    expect(res.headers["cache-control"]).toContain("immutable");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    await t.http().get("/media/..%2F..%2Fpackage.json").expect(404);
    await t.http().get("/media/0123456789abcdef0123456789abcdef.png").expect(404);
  });

  it("rejects non-images, oversized files and unauthorised uploads", async () => {
    const svg = await admin
      .post(`${API}/admin/media`)
      .attach("file", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), { filename: "a.png", contentType: "image/png" })
      .expect(415);
    expect(svg.body.code).toBe("UNSUPPORTED_MEDIA_TYPE");
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
    const tooBig = await admin.post(`${API}/admin/media`).attach("file", big, { filename: "big.png" }).expect(413);
    expect(tooBig.body.code).toBe("PAYLOAD_TOO_LARGE");
    await admin.post(`${API}/admin/media`).expect(400);
    await customer.post(`${API}/admin/media`).attach("file", PNG, { filename: "a.png" }).expect(403);
  });
});

describe("inventory", () => {
  it("adjusts stock through the ledger and never goes negative", async () => {
    const m = await admin
      .post(`${API}/admin/inventory/adjust`)
      .send({ productId: ids.fridge, delta: 3, reason: "RESTOCK", note: "চালান" })
      .expect(201);
    expect(m.body).toMatchObject({ delta: 3, resultingStock: 5, reason: "RESTOCK" });
    const neg = await admin.post(`${API}/admin/inventory/adjust`).send({ productId: ids.fridge, delta: -9, reason: "DAMAGE" }).expect(409);
    expect(neg.body.code).toBe("OUT_OF_STOCK");
    await admin.post(`${API}/admin/inventory/adjust`).send({ productId: ids.fridge, setTo: 2, reason: "ADJUSTMENT" }).expect(201);
    await admin.post(`${API}/admin/inventory/adjust`).send({ productId: ids.tshirt, delta: 1, reason: "RESTOCK" }).expect(400);
    const mv = await admin.get(`${API}/admin/inventory/movements?productId=${ids.fridge}`).expect(200);
    expect(mv.body.items.map((x: { delta: number }) => x.delta)).toEqual([-3, 3]);
    expect(await t.prisma.auditLog.count({ where: { action: "inventory.adjust" } })).toBe(2);
    const low = await admin.get(`${API}/admin/inventory?lowStock=true`).expect(200);
    expect(low.body.items[0]).toMatchObject({ stock: 0, variantId: ids.tsL });
  });

  it("sells the last unit exactly once under concurrency", async () => {
    const inv = t.app.get(InventoryService);
    const sell = () =>
      t.prisma
        .$transaction((tx) =>
          inv.decrementForOrder(tx, [{ productId: ids.tshirt, variantId: ids.tsM, quantity: 1 }], { id: `ORD-${Math.random()}` }),
        )
        .then(
          () => "ok",
          (e: { code?: string; details?: { lines: unknown[] } }) => e.code,
        );
    const results = await Promise.all([sell(), sell(), sell()]);
    expect(results.filter((r) => r === "ok")).toHaveLength(1);
    expect(results.filter((r) => r === "OUT_OF_STOCK")).toHaveLength(2);
    expect((await t.prisma.productVariant.findUniqueOrThrow({ where: { id: ids.tsM } })).stock).toBe(0);
    expect(await t.prisma.inventoryMovement.count({ where: { variantId: ids.tsM, reason: "ORDER" } })).toBe(1);
    await t.prisma.$transaction((tx) =>
      inv.restockForOrder(tx, [{ productId: ids.tshirt, variantId: ids.tsM, quantity: 1 }], { id: "ORD-cancel" }),
    );
    expect((await t.prisma.productVariant.findUniqueOrThrow({ where: { id: ids.tsM } })).stock).toBe(1);
  });
});

describe("cart and coupons", () => {
  it("prices on the server, applies flash sales and merges the guest cart on login", async () => {
    const now = Date.now();
    await admin
      .post(`${API}/admin/campaigns`)
      .send({
        type: "FLASH_SALE",
        name: "ঈদ সেল",
        startsAt: new Date(now - 60_000).toISOString(),
        endsAt: new Date(now + 3_600_000).toISOString(),
        products: [{ productId: ids.cotton, salePrice: 1000 }],
      })
      .expect(201);
    const active = await t.http().get(`${API}/campaigns/active`).expect(200);
    expect(active.body.flashSale.products[0]).toMatchObject({ slug: "cotton-saree", price: 1000, compareAtPrice: 1200 });

    const guest = t.agent();
    const add = await guest.post(`${API}/cart/items`).send({ productId: ids.cotton, quantity: 2 }).expect(200);
    expect(String(add.headers["set-cookie"])).toMatch(/kb_cart=.*HttpOnly/i);
    expect(add.body).toMatchObject({ subtotal: 2000, itemCount: 2 });
    await guest.post(`${API}/cart/items`).send({ productId: ids.tshirt, quantity: 1 }).expect(400); // variant required
    await guest.post(`${API}/cart/items`).send({ productId: ids.tshirt, variantId: ids.tsL, quantity: 1 }).expect(409); // out of stock
    await guest.post(`${API}/cart/items`).send({ productId: ids.draft, quantity: 1 }).expect(404);
    await guest.post(`${API}/cart/items`).send({ productId: ids.cotton, quantity: 1, unitPrice: 1 }).expect(400); // no client prices
    const capped = await guest.post(`${API}/cart/items`).send({ productId: ids.cotton, quantity: 9 }).expect(200);
    expect(capped.body.lines[0].quantity).toBe(5); // stock 5

    await customer.post(`${API}/cart/items`).send({ productId: ids.fridge, quantity: 1 }).expect(200);
    await guest.post(`${API}/auth/login`).send({ email: "customer@example.test", password: PASSWORD }).expect(200);
    const merged = await guest.get(`${API}/cart`).expect(200);
    expect(merged.body.lines.map((l: { product: { slug: string } }) => l.product.slug).sort()).toEqual(["cotton-saree", "fridge"]);
    expect(await t.prisma.cart.count({ where: { status: "MERGED" } })).toBe(1);
  });

  it("enforces coupon rules and limits", async () => {
    await admin.post(`${API}/admin/coupons`).send({ code: "save10", type: "PERCENT", value: 10, maxDiscount: 300 }).expect(201);
    await admin.post(`${API}/admin/coupons`).send({ code: "ONCE", type: "FIXED", value: 100, perUserLimit: 1 }).expect(201);
    await admin.post(`${API}/admin/coupons`).send({ code: "BIG", type: "FIXED", value: 100, minSubtotal: 999999 }).expect(201);
    await admin.post(`${API}/admin/coupons`).send({ code: "BAD", type: "PERCENT", value: 150 }).expect(400);

    const applied = await customer.post(`${API}/cart/coupon`).send({ code: "save10" }).expect(200);
    expect(applied.body.coupon).toMatchObject({ code: "SAVE10" });
    expect(applied.body.discount).toBe(300);
    const min = await customer.post(`${API}/cart/coupon`).send({ code: "BIG" }).expect(422);
    expect(min.body.code).toBe("COUPON_INVALID");
    await customer.post(`${API}/cart/coupon`).send({ code: "NOPE" }).expect(422);

    const guest = t.agent();
    await guest.post(`${API}/cart/items`).send({ productId: ids.fridge, quantity: 1 }).expect(200);
    const loginNeeded = await guest.post(`${API}/cart/coupon`).send({ code: "ONCE" }).expect(422);
    expect(loginNeeded.body.message).toMatch(/লগইন/);

    // Per-user and global limits through the checkout contract.
    const coupons = t.app.get(CouponService);
    const once = await t.prisma.coupon.findUniqueOrThrow({ where: { code: "ONCE" } });
    const order = await t.prisma.order.create({
      data: {
        orderNumber: "KB-T-1",
        status: "CONFIRMED",
        paymentProvider: "COD",
        customerName: "x",
        customerEmail: "customer@example.test",
        customerPhone: "01712345678",
        shippingMethodCode: "std",
        shippingMethodName: "std",
        subtotal: "100.00",
        grandTotal: "100.00",
        userId: customerId,
      },
    });
    await t.prisma.$transaction((tx) =>
      coupons.redeem(tx, { couponId: once.id, orderId: order.id, userId: customerId, amountPaisa: 10000 }),
    );
    const again = await customer.post(`${API}/cart/coupon`).send({ code: "ONCE" }).expect(422);
    expect(again.body.message).toMatch(/সর্বোচ্চ/);
    await t.prisma.coupon.update({ where: { code: "SAVE10" }, data: { usageLimit: 1, usedCount: 1 } });
    const cart = await customer.get(`${API}/cart`).expect(200);
    expect(cart.body.discount).toBe(0);
    expect(cart.body.couponError).toBeTruthy();
  });
});

describe("wishlist and reviews", () => {
  it("manages the wishlist", async () => {
    await t.agent().get(`${API}/me/wishlist`).expect(401);
    await customer.put(`${API}/me/wishlist/${ids.cotton}`).expect(200);
    await customer.put(`${API}/me/wishlist/${ids.cotton}`).expect(200);
    await customer.put(`${API}/me/wishlist/${ids.draft}`).expect(404);
    const list = await customer.get(`${API}/me/wishlist`).expect(200);
    expect(list.body.items).toHaveLength(1);
    expect(list.body.items[0].product.slug).toBe("cotton-saree");
    await customer.delete(`${API}/me/wishlist/${ids.cotton}`).expect(204);
  });

  it("allows reviews only for delivered purchases and updates aggregates on moderation", async () => {
    const body = { rating: 4, title: "ভালো", comment: "কাপড়ের মান খুব ভালো লেগেছে" };
    expect((await customer.post(`${API}/products/fridge/reviews`).send(body).expect(403)).body.code).toBe("REVIEW_NOT_ALLOWED");
    await t.prisma.order.create({
      data: {
        orderNumber: "KB-T-2",
        status: "DELIVERED",
        deliveredAt: new Date(),
        paymentProvider: "COD",
        customerName: "x",
        customerEmail: "customer@example.test",
        customerPhone: "01712345678",
        shippingMethodCode: "std",
        shippingMethodName: "std",
        subtotal: "45000.00",
        grandTotal: "45000.00",
        userId: customerId,
        items: {
          create: [
            {
              productId: ids.fridge,
              productName: "ফ্রিজ",
              productSlug: "fridge",
              unitPrice: "45000.00",
              quantity: 1,
              lineTotal: "45000.00",
            },
          ],
        },
      },
    });
    expect((await customer.get(`${API}/products/fridge/reviews/eligibility`).expect(200)).body.eligible).toBe(true);
    const created = await customer.post(`${API}/products/fridge/reviews`).send(body).expect(201);
    expect(created.body).toMatchObject({ status: "PENDING", verifiedPurchase: true, authorName: "রহিম ক্রেতা" });
    expect((await customer.post(`${API}/products/fridge/reviews`).send(body).expect(409)).body.code).toBe("REVIEW_EXISTS");
    expect((await t.http().get(`${API}/products/fridge/reviews`).expect(200)).body.total).toBe(0);

    await admin.patch(`${API}/admin/reviews/${created.body.id}`).send({ status: "APPROVED" }).expect(200);
    const pub = await t.http().get(`${API}/products/fridge/reviews`).expect(200);
    expect(pub.body.summary).toMatchObject({ average: 4, count: 1 });
    const p = await t.prisma.product.findUniqueOrThrow({ where: { id: ids.fridge } });
    expect(p.ratingAvg.toString()).toBe("4");
    expect(p.reviewsCount).toBe(1);
    expect(await t.prisma.auditLog.count({ where: { action: "review.moderate" } })).toBe(1);
  });
});
