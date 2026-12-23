/*
 * Database integrity tests (A02). They talk to a real PostgreSQL database with the migrations applied:
 *   cd backend
 *   node scripts/db-create.mjs kb_a02
 *   DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a02 npx prisma migrate deploy
 *   DB_TEST_URL=postgresql://postgres:postgres@localhost:54329/kb_a02 npx jest --config test/jest-e2e.config.cjs --runInBand test/db
 * Every test creates its own uniquely-named rows and the suite removes them afterwards.
 */
import { randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "../../src/generated/prisma/client";

const url = process.env.DB_TEST_URL ?? process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54329/kb_a02";
if (/\/kb_dev(\?|$)/.test(url)) throw new Error("DB integrity tests must not run against kb_dev");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const run = randomUUID().slice(0, 8);
const tag = (s: string) => `t${run}-${s}`;

const created = { users: [] as string[], products: [] as string[], categories: [] as string[], orders: [] as string[] };

async function category(slug = tag(`cat-${randomUUID().slice(0, 6)}`), parentId: string | null = null) {
  const c = await prisma.category.create({ data: { slug, name: "পরীক্ষা ক্যাটাগরি", parentId } });
  created.categories.push(c.id);
  return c;
}

async function product(opts: { stock?: number; withVariant?: number } = {}) {
  const cat = await category();
  const slug = tag(`p-${randomUUID().slice(0, 6)}`);
  const p = await prisma.product.create({
    data: {
      slug,
      name: "পরীক্ষামূলক পণ্য",
      description: "বর্ণনা",
      categoryId: cat.id,
      price: new Prisma.Decimal("100.00"),
      stock: opts.stock ?? 5,
      status: "ACTIVE",
      variants:
        opts.withVariant !== undefined
          ? {
              create: {
                sku: `${slug}-V1`.toUpperCase(),
                options: { color: "কালো" },
                price: new Prisma.Decimal("100.00"),
                stock: opts.withVariant,
              },
            }
          : undefined,
    },
    include: { variants: true },
  });
  created.products.push(p.id);
  return p;
}

async function user(email = `${tag(randomUUID().slice(0, 6))}@example.test`) {
  const u = await prisma.user.create({ data: { email, fullName: "Test User", passwordHash: "$argon2id$test" } });
  created.users.push(u.id);
  return u;
}

async function order(userId: string | null = null) {
  const o = await prisma.order.create({
    data: {
      orderNumber: tag(`O${randomUUID().slice(0, 6)}`).slice(0, 32),
      userId,
      status: "CONFIRMED",
      paymentProvider: "COD",
      customerName: "ক্রেতা",
      customerEmail: "buyer@example.test",
      customerPhone: "01711111111",
      shippingMethodCode: "standard",
      shippingMethodName: "স্ট্যান্ডার্ড",
      subtotal: new Prisma.Decimal("200.00"),
      shippingTotal: new Prisma.Decimal("60.00"),
      grandTotal: new Prisma.Decimal("260.00"),
    },
  });
  created.orders.push(o.id);
  return o;
}

/** Error code + message (+ meta) of a promise that must reject. */
async function errorOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; message?: string; meta?: unknown };
    return `${err.code ?? ""} ${err.message ?? ""} ${JSON.stringify(err.meta ?? {})}`;
  }
  throw new Error("expected the operation to fail, but it succeeded");
}

const CHECK_VIOLATION = /23514|check constraint|_chk/i;
const UNIQUE_VIOLATION = /P2002|23505|unique/i;
const FK_VIOLATION = /P2003|P2014|23001|23503|foreign key|restrict/i;

afterAll(async () => {
  // Orders are RESTRICT-protected by design; remove their children explicitly.
  if (created.orders.length) {
    const where = { orderId: { in: created.orders } };
    await prisma.paymentEvent.deleteMany({ where: { payment: { orderId: { in: created.orders } } } });
    await prisma.refund.deleteMany({ where });
    await prisma.payment.deleteMany({ where });
    await prisma.couponRedemption.deleteMany({ where });
    await prisma.orderItem.deleteMany({ where });
    await prisma.orderAddress.deleteMany({ where });
    await prisma.orderStatusHistory.deleteMany({ where });
    await prisma.order.deleteMany({ where: { id: { in: created.orders } } });
  }
  await prisma.paymentEvent.deleteMany({ where: { providerEventId: { startsWith: tag("") } } });
  await prisma.cart.deleteMany({ where: { guestTokenHash: { startsWith: tag("") } } });
  await prisma.inventoryMovement.deleteMany({ where: { productId: { in: created.products } } });
  await prisma.product.deleteMany({ where: { id: { in: created.products } } });
  await prisma.category.deleteMany({ where: { id: { in: created.categories }, parentId: { not: null } } });
  await prisma.category.deleteMany({ where: { id: { in: created.categories } } });
  await prisma.user.deleteMany({ where: { id: { in: created.users } } });
  await prisma.coupon.deleteMany({ where: { code: { startsWith: `T${run}`.toUpperCase() } } });
  await prisma.$disconnect();
});

describe("database encoding", () => {
  it("is UTF8 and round-trips Bengali text", async () => {
    const [{ enc }] = await prisma.$queryRaw<
      { enc: string }[]
    >`SELECT pg_encoding_to_char(encoding) AS enc FROM pg_database WHERE datname = current_database()`;
    expect(enc).toBe("UTF8");
    const c = await category(tag("bn"));
    const back = await prisma.category.findUniqueOrThrow({ where: { id: c.id } });
    expect(back.name).toBe("পরীক্ষা ক্যাটাগরি");
  });
});

describe("unique constraints", () => {
  it("rejects a duplicate email", async () => {
    const u = await user();
    expect(await errorOf(prisma.user.create({ data: { email: u.email, fullName: "Dup", passwordHash: "x" } }))).toMatch(UNIQUE_VIOLATION);
  });

  it("rejects a duplicate product slug and variant SKU", async () => {
    const p = await product({ withVariant: 1 });
    expect(
      await errorOf(prisma.product.create({ data: { slug: p.slug, name: "x", description: "x", categoryId: p.categoryId, price: 1 } })),
    ).toMatch(UNIQUE_VIOLATION);
    expect(await errorOf(prisma.productVariant.create({ data: { productId: p.id, sku: p.variants[0].sku, price: 1 } }))).toMatch(
      UNIQUE_VIOLATION,
    );
  });

  it("allows only one default address per user", async () => {
    const u = await user();
    const base = {
      userId: u.id,
      label: "বাসা",
      fullName: "নাম",
      phone: "01711111111",
      division: "ঢাকা",
      district: "ঢাকা",
      upazila: "ধানমন্ডি",
      addressLine: "রোড ১, বাড়ি ২",
    };
    await prisma.address.create({ data: { ...base, isDefault: true } });
    await prisma.address.create({ data: { ...base, isDefault: false } });
    expect(await errorOf(prisma.address.create({ data: { ...base, isDefault: true } }))).toMatch(UNIQUE_VIOLATION);
  });

  it("allows only one ACTIVE cart per user (merged carts are fine)", async () => {
    const u = await user();
    await prisma.cart.create({ data: { userId: u.id } });
    await prisma.cart.create({ data: { userId: u.id, status: "MERGED" } });
    expect(await errorOf(prisma.cart.create({ data: { userId: u.id } }))).toMatch(UNIQUE_VIOLATION);
  });

  it("deduplicates cart lines including NULL variants", async () => {
    const p = await product({ withVariant: 3 });
    const cart = await prisma.cart.create({ data: { guestTokenHash: tag(randomUUID()) } });
    await prisma.cartItem.create({ data: { cartId: cart.id, productId: p.id, quantity: 1 } });
    expect(await errorOf(prisma.cartItem.create({ data: { cartId: cart.id, productId: p.id, quantity: 2 } }))).toMatch(UNIQUE_VIOLATION);
    await prisma.cartItem.create({ data: { cartId: cart.id, productId: p.id, variantId: p.variants[0].id, quantity: 1 } });
    expect(
      await errorOf(prisma.cartItem.create({ data: { cartId: cart.id, productId: p.id, variantId: p.variants[0].id, quantity: 1 } })),
    ).toMatch(UNIQUE_VIOLATION);
  });

  it("records a webhook event only once per provider", async () => {
    const eventId = tag(randomUUID());
    const data = { provider: "SANDBOX" as const, providerEventId: eventId, type: "payment.succeeded", signatureValid: true, payload: {} };
    await prisma.paymentEvent.create({ data });
    expect(await errorOf(prisma.paymentEvent.create({ data }))).toMatch(UNIQUE_VIOLATION);
    await prisma.paymentEvent.create({ data: { ...data, provider: "STRIPE" } });
  });

  it("rejects a reused idempotency key in the same scope", async () => {
    const base = { key: randomUUID(), scope: tag("POST /orders"), requestHash: "h", expiresAt: new Date(Date.now() + 86_400_000) };
    await prisma.idempotencyKey.create({ data: base });
    expect(await errorOf(prisma.idempotencyKey.create({ data: base }))).toMatch(UNIQUE_VIOLATION);
    await prisma.idempotencyKey.deleteMany({ where: { scope: base.scope } });
  });
});

describe("CHECK constraints", () => {
  it("rejects negative stock on products and variants", async () => {
    const p = await product({ withVariant: 1 });
    expect(await errorOf(prisma.product.update({ where: { id: p.id }, data: { stock: -1 } }))).toMatch(CHECK_VIOLATION);
    expect(await errorOf(prisma.productVariant.update({ where: { id: p.variants[0].id }, data: { stock: { decrement: 2 } } }))).toMatch(
      CHECK_VIOLATION,
    );
  });

  it("rejects negative money and a discount above the subtotal", async () => {
    const p = await product();
    expect(await errorOf(prisma.product.update({ where: { id: p.id }, data: { price: new Prisma.Decimal("-0.01") } }))).toMatch(
      CHECK_VIOLATION,
    );
    const o = await order();
    expect(await errorOf(prisma.order.update({ where: { id: o.id }, data: { grandTotal: new Prisma.Decimal(-1) } }))).toMatch(
      CHECK_VIOLATION,
    );
    expect(await errorOf(prisma.order.update({ where: { id: o.id }, data: { discountTotal: new Prisma.Decimal("200.01") } }))).toMatch(
      CHECK_VIOLATION,
    );
  });

  it("rejects non-positive quantities", async () => {
    const p = await product();
    const cart = await prisma.cart.create({ data: { guestTokenHash: tag(randomUUID()) } });
    expect(await errorOf(prisma.cartItem.create({ data: { cartId: cart.id, productId: p.id, quantity: 0 } }))).toMatch(CHECK_VIOLATION);
    const o = await order();
    const item = { orderId: o.id, productName: "x", productSlug: "x", unitPrice: 1, lineTotal: 1 };
    expect(await errorOf(prisma.orderItem.create({ data: { ...item, quantity: 0 } }))).toMatch(CHECK_VIOLATION);
  });

  it("enforces review rating 1..5", async () => {
    const p = await product();
    for (const rating of [0, 6]) {
      expect(await errorOf(prisma.review.create({ data: { productId: p.id, authorName: "x", rating, comment: "x" } }))).toMatch(
        CHECK_VIOLATION,
      );
    }
    await prisma.review.create({ data: { productId: p.id, authorName: "x", rating: 5, comment: "ভালো" } });
  });

  it("enforces coupon value sanity", async () => {
    const code = (s: string) => `T${run}${s}`.toUpperCase();
    expect(await errorOf(prisma.coupon.create({ data: { code: code("P1"), type: "PERCENT", value: 101 } }))).toMatch(CHECK_VIOLATION);
    expect(await errorOf(prisma.coupon.create({ data: { code: code("F1"), type: "FIXED", value: 0 } }))).toMatch(CHECK_VIOLATION);
    expect(await errorOf(prisma.coupon.create({ data: { code: code("S1"), type: "FREE_SHIPPING", value: 10 } }))).toMatch(CHECK_VIOLATION);
    expect(await errorOf(prisma.coupon.create({ data: { code: code("lc").toLowerCase(), type: "FIXED", value: 10 } }))).toMatch(
      CHECK_VIOLATION,
    );
    const start = new Date();
    expect(
      await errorOf(prisma.coupon.create({ data: { code: code("W1"), type: "FIXED", value: 10, startsAt: start, expiresAt: start } })),
    ).toMatch(CHECK_VIOLATION);
    await prisma.coupon.create({ data: { code: code("OK"), type: "PERCENT", value: 10, maxDiscount: 300, minSubtotal: 500 } });
  });

  it("enforces lower-case emails and the Bangladeshi phone format", async () => {
    expect(await errorOf(prisma.user.create({ data: { email: tag("UPPER@example.test"), fullName: "x", passwordHash: "x" } }))).toMatch(
      CHECK_VIOLATION,
    );
    expect(
      await errorOf(
        prisma.user.create({ data: { email: `${tag("ph")}@example.test`, fullName: "x", passwordHash: "x", phone: "+8801711111111" } }),
      ),
    ).toMatch(CHECK_VIOLATION);
  });

  it("requires a cart owner and a valid campaign window", async () => {
    expect(await errorOf(prisma.cart.create({ data: {} }))).toMatch(CHECK_VIOLATION);
    const now = new Date();
    expect(await errorOf(prisma.campaign.create({ data: { type: "FLASH_SALE", name: "x", startsAt: now, endsAt: now } }))).toMatch(
      CHECK_VIOLATION,
    );
  });

  it("caps the refunded amount at the payment amount", async () => {
    const o = await order();
    const pay = await prisma.payment.create({ data: { orderId: o.id, provider: "SANDBOX", amount: new Prisma.Decimal("260.00") } });
    expect(await errorOf(prisma.payment.update({ where: { id: pay.id }, data: { refundedAmount: new Prisma.Decimal("260.01") } }))).toMatch(
      CHECK_VIOLATION,
    );
  });
});

describe("foreign keys, cascade and restrict rules", () => {
  it("rejects rows pointing at missing parents", async () => {
    expect(await errorOf(prisma.productVariant.create({ data: { productId: randomUUID(), sku: tag("orphan"), price: 1 } }))).toMatch(
      FK_VIOLATION,
    );
  });

  it("cascades product deletion to variants, images, attributes and cart lines", async () => {
    const p = await product({ withVariant: 2 });
    await prisma.productImage.create({ data: { productId: p.id, url: "/x.svg" } });
    await prisma.productAttribute.create({ data: { productId: p.id, key: "fabric", label: "কাপড়", value: "সুতি" } });
    const cart = await prisma.cart.create({ data: { guestTokenHash: tag(randomUUID()) } });
    await prisma.cartItem.create({ data: { cartId: cart.id, productId: p.id, variantId: p.variants[0].id, quantity: 1 } });
    await prisma.product.delete({ where: { id: p.id } });
    expect(await prisma.productVariant.count({ where: { productId: p.id } })).toBe(0);
    expect(await prisma.productImage.count({ where: { productId: p.id } })).toBe(0);
    expect(await prisma.productAttribute.count({ where: { productId: p.id } })).toBe(0);
    expect(await prisma.cartItem.count({ where: { cartId: cart.id } })).toBe(0);
  });

  it("restricts deleting a product with inventory history, and a category with products or children", async () => {
    const p = await product();
    await prisma.inventoryMovement.create({ data: { productId: p.id, reason: "INITIAL", delta: 5, resultingStock: 5 } });
    expect(await errorOf(prisma.product.delete({ where: { id: p.id } }))).toMatch(FK_VIOLATION);
    expect(await errorOf(prisma.category.delete({ where: { id: p.categoryId } }))).toMatch(FK_VIOLATION);
    const parent = await category();
    await category(undefined, parent.id);
    expect(await errorOf(prisma.category.delete({ where: { id: parent.id } }))).toMatch(FK_VIOLATION);
  });

  it("keeps orders when a user is deleted, and cascades the user's sessions", async () => {
    const u = await user();
    await prisma.session.create({
      data: {
        userId: u.id,
        tokenHash: tag(randomUUID()),
        expiresAt: new Date(Date.now() + 1000),
        absoluteExpiresAt: new Date(Date.now() + 2000),
      },
    });
    const o = await order(u.id);
    await prisma.user.delete({ where: { id: u.id } });
    expect(await prisma.session.count({ where: { userId: u.id } })).toBe(0);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).userId).toBeNull();
  });

  it("never lets an order with items be deleted", async () => {
    const o = await order();
    await prisma.orderItem.create({
      data: { orderId: o.id, productName: "x", productSlug: "x", unitPrice: 100, quantity: 2, lineTotal: 200 },
    });
    expect(await errorOf(prisma.order.delete({ where: { id: o.id } }))).toMatch(FK_VIOLATION);
  });

  it("keeps order item snapshots when the product is deleted", async () => {
    const p = await product({ stock: 0 });
    const o = await order();
    const item = await prisma.orderItem.create({
      data: { orderId: o.id, productId: p.id, productName: p.name, productSlug: p.slug, unitPrice: 100, quantity: 1, lineTotal: 100 },
    });
    await prisma.product.delete({ where: { id: p.id } });
    const kept = await prisma.orderItem.findUniqueOrThrow({ where: { id: item.id } });
    expect(kept.productId).toBeNull();
    expect(kept.productName).toBe(p.name);
  });
});

describe("concurrent stock decrement", () => {
  it("sells the last unit exactly once", async () => {
    const p = await product({ withVariant: 1 });
    const variantId = p.variants[0].id;
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

    const attempt = (delayBefore: number) =>
      prisma.$transaction(
        async (tx) => {
          await sleep(delayBefore);
          const res = await tx.productVariant.updateMany({
            where: { id: variantId, stock: { gte: 1 } },
            data: { stock: { decrement: 1 } },
          });
          if (res.count !== 1) throw new Error("OUT_OF_STOCK");
          await sleep(300); // hold the row lock so the other transaction must wait and re-check
          return "sold";
        },
        { timeout: 10_000, maxWait: 10_000 },
      );

    const results = await Promise.allSettled([attempt(0), attempt(50)]);
    const failed = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(failed).toHaveLength(1);
    expect(String(failed[0].reason)).toMatch(/OUT_OF_STOCK/);
    expect((await prisma.productVariant.findUniqueOrThrow({ where: { id: variantId } })).stock).toBe(0);
  });
});

describe("Decimal money", () => {
  it("round-trips without floating point error", async () => {
    const p = await product();
    await prisma.product.update({
      where: { id: p.id },
      data: { price: new Prisma.Decimal("0.10"), compareAtPrice: new Prisma.Decimal("9999999999.99") },
    });
    const back = await prisma.product.findUniqueOrThrow({ where: { id: p.id } });
    expect(back.price.toFixed(2)).toBe("0.10");
    expect(back.compareAtPrice?.toFixed(2)).toBe("9999999999.99");
    expect(back.price.plus(new Prisma.Decimal("0.20")).toFixed(2)).toBe("0.30");
    const [{ total }] = await prisma.$queryRaw<{ total: string }[]>`SELECT (0.10::numeric(12,2) + 0.20::numeric(12,2))::text AS total`;
    expect(total).toBe("0.30");
  });

  it("rounds to 2 decimals and rejects values beyond Decimal(12,2)", async () => {
    const p = await product();
    await prisma.product.update({ where: { id: p.id }, data: { price: new Prisma.Decimal("10.005") } });
    expect((await prisma.product.findUniqueOrThrow({ where: { id: p.id } })).price.toFixed(2)).toBe("10.01");
    expect(await errorOf(prisma.product.update({ where: { id: p.id }, data: { price: new Prisma.Decimal("10000000000") } }))).toMatch(
      /22003|overflow|out of range|P2020/i,
    );
  });
});
