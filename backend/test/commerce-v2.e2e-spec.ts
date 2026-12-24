/**
 * Features v2 commerce e2e (Agent 14): back-in-stock alerts (#16), coupon wallet and best coupon (#15), today's deal (#14),
 * frequently bought together (#10), abandoned carts (#19), WELCOME10 first-order rule (#2).
 * Run: DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54329/kb_a14 npx jest --config test/jest-e2e.config.cjs --runInBand test/commerce-v2.e2e-spec.ts
 * Throttling stays on (the stock-alert 429 is checked last); the global and auth limits are raised so the other tests are not throttled.
 */
import { hash } from "@node-rs/argon2";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import * as path from "node:path";
import type TestAgent from "supertest/lib/agent";
import { seedReference } from "../prisma/seed";
import { AuthModule } from "../src/modules/auth/auth.module";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const PASSWORD = "Test-pass-1234";
const API = "/api/v1";
const mediaRoot = mkdtempSync(path.join(tmpdir(), "kb-a14-media-"));

let t: TestApp;
let admin: TestAgent;
let customer: TestAgent;
let guest: TestAgent;
let customerId: string;
const ids: Record<string, string> = {};
let stockAlertId: string;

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
  const fashion = await p.category.create({ data: { slug: "fashion", name: "ফ্যাশন", nameEn: "Fashion", position: 1 } });
  const electronics = await p.category.create({ data: { slug: "electronics", name: "ইলেকট্রনিক্স", position: 2 } });
  const mk = (data: Record<string, unknown>) =>
    p.product.create({ data: { description: "", status: "ACTIVE", publishedAt: new Date(), ...data } as never });
  const tee = await mk({ slug: "tee-basic", name: "বেসিক টি-শার্ট", categoryId: fashion.id, price: "500.00", stock: 0 });
  const fridge = await mk({ slug: "fridge", name: "ফ্রিজ", categoryId: electronics.id, price: "45000.00", stock: 2 });
  const kettle = await mk({ slug: "kettle", name: "কেটলি", categoryId: electronics.id, price: "1200.00", stock: 5, soldCount: 10 });
  const blender = await mk({ slug: "blender", name: "ব্লেন্ডার", categoryId: electronics.id, price: "3000.00", stock: 4, soldCount: 3 });
  Object.assign(ids, { tee: tee.id, fridge: fridge.id, kettle: kettle.id, blender: blender.id });
}

/** A prior order with the given lines (orders are created directly: the checkout flow is covered by orders.e2e-spec). */
async function insertOrder(
  orderNumber: string,
  status: "DELIVERED" | "PENDING_PAYMENT" | "CANCELLED",
  paymentStatus: "PAID" | "PENDING" | "CANCELLED",
  lines: { productId: string; price: number }[],
  userId: string | null = null,
) {
  const subtotal = lines.reduce((s, l) => s + l.price, 0);
  return t.prisma.order.create({
    data: {
      orderNumber,
      userId,
      status,
      paymentStatus,
      paymentProvider: "COD",
      customerName: "পরীক্ষা ক্রেতা",
      customerEmail: userId ? "customer@example.test" : "old.guest@example.test",
      customerPhone: "01700000001",
      shippingMethodCode: "STANDARD",
      shippingMethodName: "স্ট্যান্ডার্ড",
      subtotal,
      grandTotal: subtotal,
      items: {
        create: lines.map((l) => ({
          productId: l.productId,
          productName: "পণ্য",
          productSlug: "x",
          unitPrice: l.price,
          quantity: 1,
          lineTotal: l.price,
        })),
      },
    },
  });
}

beforeAll(async () => {
  t = await createTestApp({
    imports: [AuthModule],
    env: { MEDIA_ROOT: mediaRoot, THROTTLE_GLOBAL_LIMIT: "10000", THROTTLE_AUTH_LIMIT: "1000" },
  });
  await truncateAll(t.prisma);
  await seedReference(t.prisma);
  await makeUser("admin@example.test", "admin");
  const c = await makeUser("customer@example.test", "customer", "রহিম ক্রেতা");
  customerId = c.id;
  admin = await login(t.agent(), "admin@example.test");
  customer = await login(t.agent(), "customer@example.test");
  guest = t.agent();
  await seedCatalogue();
});

afterAll(async () => {
  await t?.close();
  rmSync(mediaRoot, { recursive: true, force: true });
});

describe("welcome coupon seed (#2)", () => {
  it("creates WELCOME10 once and never overwrites an admin edit", async () => {
    const row = await t.prisma.coupon.findUniqueOrThrow({ where: { code: "WELCOME10" } });
    expect(row).toMatchObject({ type: "PERCENT", firstOrderOnly: true, isActive: true, isPublic: true });
    expect(Number(row.value.toString())).toBe(10);
    await t.prisma.coupon.update({ where: { code: "WELCOME10" }, data: { isActive: false } });
    await seedReference(t.prisma);
    const again = await t.prisma.coupon.findUniqueOrThrow({ where: { code: "WELCOME10" } });
    expect(again.isActive).toBe(false);
    expect(await t.prisma.coupon.count({ where: { code: "WELCOME10" } })).toBe(1);
    await t.prisma.coupon.update({ where: { code: "WELCOME10" }, data: { isActive: true } });
  });
});

describe("coupon wallet and best coupon (#15, #2)", () => {
  it("best coupon is null for an empty cart and the WELCOME10 discount (capped) for a guest cart", async () => {
    const empty = await guest.get(`${API}/cart/coupons/best`).expect(200);
    expect(empty.body).toEqual({ code: null, estimatedDiscount: 0 });
    await guest.post(`${API}/cart/items`).send({ productId: ids.blender, quantity: 1 }).expect(200);
    const best = await guest.get(`${API}/cart/coupons/best`).expect(200);
    // 10% of 3000 = 300, capped at 200
    expect(best.body).toEqual({ code: "WELCOME10", estimatedDiscount: 200 });
  });

  it("the wallet needs a signed-in customer and prices coupons against the customer's cart", async () => {
    await t.http().get(`${API}/me/coupons`).expect(401);
    await customer.post(`${API}/cart/items`).send({ productId: ids.kettle, quantity: 1 }).expect(200);
    const res = await customer.get(`${API}/me/coupons`).expect(200);
    const welcome = res.body.items.find((i: { code: string }) => i.code === "WELCOME10");
    expect(welcome).toMatchObject({
      applicable: true,
      type: "PERCENT",
      value: 10,
      minSubtotal: 500,
      maxDiscount: 200,
      estimatedDiscount: 120,
    });
    expect(welcome).not.toHaveProperty("reason");
  });

  it("a customer with an earlier order gets FIRST_ORDER_ONLY on checkout and no longer sees the coupon in the wallet", async () => {
    await insertOrder("KB-T-PRIOR-1", "DELIVERED", "PAID", [{ productId: ids.kettle, price: 1200 }], customerId);
    const wallet = await customer.get(`${API}/me/coupons`).expect(200);
    expect(wallet.body.items.find((i: { code: string }) => i.code === "WELCOME10")).toBeUndefined();
    const best = await customer.get(`${API}/cart/coupons/best`).expect(200);
    expect(best.body).toEqual({ code: null, estimatedDiscount: 0 });
    const apply = await customer.post(`${API}/cart/coupon`).send({ code: "WELCOME10" }).expect(422);
    expect(apply.body.code).toBe("COUPON_INVALID");
    expect(apply.body.details.reason).toBe("FIRST_ORDER_ONLY");
  });
});

describe("back in stock alerts (#16)", () => {
  it("validates the target and the contact", async () => {
    await guest.post(`${API}/products/${ids.tee}/stock-alerts`).send({}).expect(400);
    await guest.post(`${API}/products/${ids.fridge}/stock-alerts`).send({ email: "stock.buyer@example.test" }).expect(409);
    await guest.post(`${API}/products/${ids.tee}/stock-alerts`).send({ email: "not-an-email" }).expect(400);
  });

  it("subscribes a guest once (idempotent) and a signed-in customer with the account email", async () => {
    await guest.post(`${API}/products/${ids.tee}/stock-alerts`).send({ email: "Stock.Buyer@Example.test" }).expect(202);
    await guest.post(`${API}/products/${ids.tee}/stock-alerts`).send({ email: "stock.buyer@example.test" }).expect(202);
    expect(await t.prisma.stockAlert.count({ where: { productId: ids.tee, email: "stock.buyer@example.test" } })).toBe(1);
    await customer.post(`${API}/products/${ids.tee}/stock-alerts`).send({}).expect(202);
    const mine = await customer.get(`${API}/me/stock-alerts`).expect(200);
    expect(mine.body.items).toHaveLength(1);
    expect(mine.body.items[0]).toMatchObject({ status: "PENDING", product: { slug: "tee-basic" } });
    stockAlertId = mine.body.items[0].id;
  });

  it("a restock from zero queues one mail per subscriber and marks the alerts notified", async () => {
    await admin.post(`${API}/admin/inventory/adjust`).send({ productId: ids.tee, delta: 2, reason: "RESTOCK" }).expect(201);
    const alerts = await t.prisma.stockAlert.findMany({ where: { productId: ids.tee } });
    expect(alerts).toHaveLength(2);
    expect(alerts.every((a) => a.status === "NOTIFIED" && a.notifiedAt !== null)).toBe(true);
    const mails = await t.prisma.emailOutbox.findMany({ where: { template: "back-in-stock" } });
    expect(mails.map((m) => m.to).sort()).toEqual(["customer@example.test", "stock.buyer@example.test"]);
    expect(mails[0].subject).toBeTruthy();
    // A second restock (not from zero) queues nothing new.
    await admin.post(`${API}/admin/inventory/adjust`).send({ productId: ids.tee, delta: 1, reason: "RESTOCK" }).expect(201);
    expect(await t.prisma.emailOutbox.count({ where: { template: "back-in-stock" } })).toBe(2);
  });

  it("staff list the alerts and a customer removes their own", async () => {
    const list = await admin.get(`${API}/admin/stock-alerts`).query({ status: "NOTIFIED" }).expect(200);
    expect(list.body.total).toBe(2);
    expect(list.body.items[0]).toMatchObject({ status: "NOTIFIED", product: { slug: "tee-basic" } });
    await customer.delete(`${API}/me/stock-alerts/${stockAlertId}`).expect(204);
    expect((await customer.get(`${API}/me/stock-alerts`).expect(200)).body.items).toHaveLength(0);
    await customer.delete(`${API}/me/stock-alerts/${stockAlertId}`).expect(404);
  });
});

describe("today's deal (#14)", () => {
  it("is null while no deal runs", async () => {
    const res = await t.http().get(`${API}/deals/today`).expect(200);
    expect(res.body).toBeNull();
  });

  it("only staff set it, the deal price must be below the list price", async () => {
    await t.http().put(`${API}/admin/deals/today`).send({ productId: ids.fridge, dealPrice: 39999 }).expect(401);
    await customer.put(`${API}/admin/deals/today`).send({ productId: ids.fridge, dealPrice: 39999 }).expect(403);
    const bad = await admin.put(`${API}/admin/deals/today`).send({ productId: ids.fridge, dealPrice: 45000 }).expect(400);
    expect(bad.body.fieldErrors.dealPrice).toBeTruthy();
  });

  it("shows the deal publicly and the cart charges the deal price", async () => {
    const set = await admin.put(`${API}/admin/deals/today`).send({ productId: ids.fridge, dealPrice: 39999 }).expect(200);
    expect(set.body).toMatchObject({ type: "DAILY_DEAL", isActive: true });
    const deal = await guest.get(`${API}/deals/today`).expect(200);
    expect(deal.body).toMatchObject({ dealPrice: 39999, regularPrice: 45000, stockLeft: null, product: { slug: "fridge" } });
    await guest.post(`${API}/cart/items`).send({ productId: ids.fridge, quantity: 1 }).expect(200);
    const cart = await guest.get(`${API}/cart`).expect(200);
    expect(cart.body.lines.find((l: { productId: string }) => l.productId === ids.fridge).unitPrice).toBe(39999);
    // The flash-sale endpoint does not show a daily deal.
    expect((await t.http().get(`${API}/campaigns/active`).expect(200)).body.flashSale).toBeNull();
  });

  it("a new deal replaces the running one and a stock cap is reported", async () => {
    const set = await admin.put(`${API}/admin/deals/today`).send({ productId: ids.kettle, dealPrice: 999, stockLimit: 5 }).expect(200);
    expect(set.body.products[0]).toMatchObject({ productId: ids.kettle, salePrice: 999, stockLimit: 5 });
    expect(await t.prisma.campaign.count({ where: { type: "DAILY_DEAL", isActive: true } })).toBe(1);
    const deal = await t.http().get(`${API}/deals/today`).expect(200);
    expect(deal.body).toMatchObject({ dealPrice: 999, stockLeft: 5, product: { slug: "kettle" } });
    await admin.delete(`${API}/admin/deals/today`).expect(204);
    expect((await t.http().get(`${API}/deals/today`).expect(200)).body).toBeNull();
    expect((await admin.get(`${API}/admin/deals/today`).expect(200)).body).toEqual({ deal: null });
  });
});

describe("frequently bought together (#10)", () => {
  it("suggests products from confirmed or paid orders, ignoring cancelled ones", async () => {
    await insertOrder("KB-T-BT-1", "DELIVERED", "PAID", [
      { productId: ids.kettle, price: 999 },
      { productId: ids.blender, price: 3000 },
    ]);
    await insertOrder("KB-T-BT-2", "PENDING_PAYMENT", "PAID", [
      { productId: ids.kettle, price: 999 },
      { productId: ids.fridge, price: 39999 },
    ]);
    await insertOrder("KB-T-BT-3", "CANCELLED", "CANCELLED", [
      { productId: ids.kettle, price: 999 },
      { productId: ids.tee, price: 500 },
    ]);
    const res = await t.http().get(`${API}/products/kettle/bought-together`).expect(200);
    const slugs = res.body.items.map((p: { slug: string }) => p.slug).sort();
    expect(slugs).toEqual(["blender", "fridge"]);
    expect(res.body.items.length).toBeLessThanOrEqual(3);
  });

  it("falls back to the same category by sales, puts the best co-purchase first, and 404s unknown slugs", async () => {
    const res = await t.http().get(`${API}/products/blender/bought-together`).expect(200);
    expect(res.body.items[0].slug).toBe("kettle");
    expect(res.body.items.map((p: { slug: string }) => p.slug)).toContain("fridge");
    await t.http().get(`${API}/products/nope-such-product/bought-together`).expect(404);
  });
});

describe("abandoned carts (#19)", () => {
  it("lists carts idle for an hour or more with the customer when known", async () => {
    // Recent carts are not listed; the customer's and a guest's carts are made idle by hand.
    const old = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const customerCart = await t.prisma.cart.findFirstOrThrow({ where: { userId: customerId, status: "ACTIVE" } });
    await t.prisma.cart.update({ where: { id: customerCart.id }, data: { updatedAt: old } });
    await t.prisma.cartItem.updateMany({ where: { cartId: customerCart.id }, data: { updatedAt: old } });
    const guestCart = await t.prisma.cart.findFirstOrThrow({ where: { userId: null, status: "ACTIVE" } });
    await t.prisma.cart.update({ where: { id: guestCart.id }, data: { updatedAt: old } });
    await t.prisma.cartItem.updateMany({ where: { cartId: guestCart.id }, data: { updatedAt: old } });
    await t.prisma.cart.create({ data: { userId: null, guestTokenHash: "fresh-guest-token-hash", status: "ACTIVE" } });

    const res = await admin.get(`${API}/admin/carts/abandoned`).query({ olderThanMinutes: 60 }).expect(200);
    expect(res.body.total).toBe(2);
    const byId = new Map(res.body.items.map((i: { cartId: string }) => [i.cartId, i]));
    expect(byId.get(customerCart.id)).toMatchObject({ customer: { email: "customer@example.test" }, itemCount: 1 });
    expect(byId.get(guestCart.id)).toMatchObject({ customer: null, itemCount: 2 });
    await customer.get(`${API}/admin/carts/abandoned`).expect(403);
  });
});

describe("back in stock throttling (#16)", () => {
  it("answers 429 after 10 subscriptions per client IP in 10 minutes", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await guest.post(`${API}/products/${ids.fridge}/stock-alerts`).send({ email: `burst${i}@example.test` });
      statuses.push(res.status);
    }
    expect(statuses).toContain(429);
    expect(statuses[statuses.length - 1]).toBe(429);
  });
});
