/**
 * Agent 05 e2e: checkout, orders, payments (COD + sandbox), shipping, tracking, admin order management.
 * Uses the real A04 cart (kb_cart cookie via POST /cart/items), A01 idempotency, A03 auth guard.
 * Run: DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a05 npx jest --config test/jest-e2e.config.cjs --runInBand test/orders.e2e-spec.ts
 */
import { hash } from "@node-rs/argon2";
import { randomUUID } from "node:crypto";
import type TestAgent from "supertest/lib/agent";
import { seedReference } from "../prisma/seed";
import { signPayload } from "../src/modules/payments/domain/webhook-signature";
import { SANDBOX_SIGNATURE_HEADER } from "../src/modules/payments/providers/sandbox.provider";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const API = "/api/v1";
const PASSWORD = "Test-pass-1234";
const SANDBOX_SECRET = "e2e-sandbox-secret-0123456789";

const address = {
  fullName: "রহিম উদ্দিন",
  phone: "01712345678",
  division: "ঢাকা",
  district: "ঢাকা",
  upazila: "ধানমন্ডি",
  addressLine: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
};
const customer = { fullName: "রহিম উদ্দিন", phone: "01712345678", email: "guest1@example.test" };

describe("A05 orders, checkout, payments (e2e)", () => {
  let t: TestApp;
  let admin: TestAgent;
  let support: TestAgent;
  let customerAgent: TestAgent;
  let categoryId: string;

  async function makeUser(email: string, roleName: string, verified = true) {
    const passwordHash = await hash(PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
    const role = await t.prisma.role.findUniqueOrThrow({ where: { name: roleName } });
    return t.prisma.user.create({
      data: {
        email,
        fullName: `${roleName} user`,
        phone: "01811111111",
        passwordHash,
        emailVerifiedAt: verified ? new Date() : null,
        roles: { create: [{ roleId: role.id }] },
      },
    });
  }
  async function login(email: string): Promise<TestAgent> {
    const agent = t.agent();
    await agent.post(`${API}/auth/login`).send({ email, password: PASSWORD }).expect(200);
    return agent;
  }
  async function product(slug: string, price: string, stock: number) {
    return t.prisma.product.create({
      data: { slug, name: `পণ্য ${slug}`, description: "বিবরণ", categoryId, price, stock, status: "ACTIVE", publishedAt: new Date() },
    });
  }
  /** Fills the agent's (cookie) cart through the real cart API. */
  async function fillCart(agent: TestAgent, lines: Array<{ productId: string; quantity: number }>, couponCode?: string) {
    for (const l of lines) {
      const r = await agent.post(`${API}/cart/items`).send({ productId: l.productId, quantity: l.quantity });
      if (r.status >= 300) throw new Error(`cart add failed ${r.status} ${JSON.stringify(r.body)}`);
    }
    if (couponCode) {
      const r = await agent.post(`${API}/cart/coupon`).send({ code: couponCode });
      if (r.status >= 300) throw new Error(`coupon failed ${r.status} ${JSON.stringify(r.body)}`);
    }
    return agent;
  }
  const guestWith = (lines: Array<{ productId: string; quantity: number }>, coupon?: string) => fillCart(t.agent(), lines, coupon);
  const orderBody = (extra: Record<string, unknown> = {}) => ({
    customer,
    shippingAddress: address,
    shippingMethodId: "standard",
    paymentMethod: "cod",
    ...extra,
  });
  const place = (agent: TestAgent, body: object, key: string = randomUUID()) =>
    agent.post(`${API}/orders`).set("Idempotency-Key", key).send(body);
  const stockOf = async (id: string) => (await t.prisma.product.findUniqueOrThrow({ where: { id } })).stock;

  beforeAll(async () => {
    t = await createTestApp({ env: { PAYMENT_SANDBOX_ENABLED: "true", PAYMENT_SANDBOX_SECRET: SANDBOX_SECRET } });
    await truncateAll(t.prisma);
    await seedReference(t.prisma);
    categoryId = (await t.prisma.category.create({ data: { slug: "test-cat", name: "টেস্ট" } })).id;
    await makeUser("admin@example.test", "admin");
    await makeUser("support@example.test", "support");
    await makeUser("customer@example.test", "customer");
    admin = await login("admin@example.test");
    support = await login("support@example.test");
    customerAgent = await login("customer@example.test");
  });

  afterAll(async () => {
    await t?.close();
  });

  describe("shipping + payment methods", () => {
    it("lists seeded shipping methods (UNCONFIRMED) publicly", async () => {
      const res = await t.http().get(`${API}/shipping/methods`).expect(200);
      expect(res.body.map((m: { code: string }) => m.code)).toEqual(["standard", "express", "pickup"]);
      expect(res.body[0]).toMatchObject({ baseRate: 60, freeShippingThreshold: 1500, unconfirmed: true });
    });

    it("reports real gateway availability (no fake enabled methods)", async () => {
      const res = await t.http().get(`${API}/payments/methods`).expect(200);
      const by = Object.fromEntries(res.body.map((m: { method: string }) => [m.method, m]));
      expect(by.cod).toMatchObject({ enabled: true });
      expect(by.sandbox).toMatchObject({ enabled: true, simulated: true });
      expect(by.bkash).toMatchObject({ enabled: false, reason: "NOT_CONFIGURED" });
      expect(by.card).toMatchObject({ enabled: false, reason: "NOT_CONFIGURED" });
    });

    it("admin shipping CRUD needs settings:write and is audited", async () => {
      await t.http().get(`${API}/admin/shipping-methods`).expect(401);
      await support.get(`${API}/admin/shipping-methods`).expect(403);
      const created = await admin
        .post(`${API}/admin/shipping-methods`)
        .send({ code: "zone-test", name: "জোন টেস্ট", baseRate: 100, rules: [{ division: "খুলনা", rate: 130 }], isActive: false })
        .expect(201);
      expect(created.body.rules[0]).toMatchObject({ division: "খুলনা", rate: 130 });
      await admin.patch(`${API}/admin/shipping-methods/${created.body.id}`).send({ baseRate: 110.5 }).expect(200);
      await admin.post(`${API}/admin/shipping-methods`).send({ code: "zone-test", name: "x", baseRate: 1 }).expect(409);
      await admin.delete(`${API}/admin/shipping-methods/${created.body.id}`).expect(204);
      expect(await t.prisma.auditLog.count({ where: { entityType: "ShippingMethod" } })).toBe(3);
    });
  });

  describe("quote and guest COD checkout", () => {
    it("quotes from server prices with shipping rules", async () => {
      const p = await product("quote-a", "450.00", 10);
      const agent = await guestWith([{ productId: p.id, quantity: 2 }]);
      const res = await agent.post(`${API}/checkout/quote`).send({ shippingMethodId: "standard" }).expect(200);
      expect(res.body).toMatchObject({ subtotal: 900, discount: 0, shipping: 60, tax: 0, total: 960, blocked: false });
      const big = await (
        await guestWith([{ productId: p.id, quantity: 4 }])
      )
        .post(`${API}/checkout/quote`)
        .send({ shippingMethodId: "standard" })
        .expect(200);
      expect(big.body).toMatchObject({ subtotal: 1800, shipping: 0, total: 1800 });
      expect(big.body.shippingMethod.waivedBy).toBe("THRESHOLD");
      const bad = await agent.post(`${API}/checkout/quote`).send({ shippingMethodId: "nope" }).expect(422);
      expect(bad.body.code).toBe("SHIPPING_METHOD_UNAVAILABLE");
    });

    it("places a guest COD order: CONFIRMED, payment PENDING, stock decremented, cart cleared, email captured", async () => {
      const p = await product("guest-a", "300.00", 5);
      const agent = await guestWith([{ productId: p.id, quantity: 2 }]);
      const res = await place(agent, orderBody()).expect(201);
      expect(res.body).toMatchObject({
        status: "CONFIRMED",
        paymentStatus: "PENDING",
        paymentMethod: "cod",
        subtotal: 600,
        shipping: 60,
        total: 660,
        isGuest: true,
        nextAction: null,
      });
      expect(res.body.orderNumber).toMatch(/^KB-\d{6}-[23456789A-HJKMNP-TV-Z]{6}$/);
      expect(typeof res.body.accessToken).toBe("string");
      expect(await stockOf(p.id)).toBe(3);
      expect((await agent.get(`${API}/cart`).expect(200)).body.lines).toHaveLength(0);
      expect(await t.prisma.emailOutbox.count({ where: { to: "guest1@example.test", template: "order-confirmation" } })).toBe(1);
      const stored = await t.prisma.order.findUniqueOrThrow({
        where: { orderNumber: res.body.orderNumber },
        include: { statusHistory: true, items: true, addresses: true },
      });
      expect(stored.guestAccessTokenHash).not.toBe(res.body.accessToken);
      expect(stored.statusHistory).toHaveLength(1);
      expect(stored.addresses[0]).toMatchObject({ type: "SHIPPING", district: "ঢাকা" });
      expect(stored.items[0]).toMatchObject({ productSlug: "guest-a", quantity: 2 });

      await t.http().get(`${API}/orders/${res.body.orderNumber}`).set("x-order-token", res.body.accessToken).expect(200);
      await t.http().get(`${API}/orders/${res.body.orderNumber}`).expect(404);
      await t.http().get(`${API}/orders/${res.body.orderNumber}`).set("x-order-token", "wrong").expect(404);
      const ps = await t
        .http()
        .get(`${API}/orders/${res.body.orderNumber}/payment-status`)
        .set("x-order-token", res.body.accessToken)
        .expect(200);
      expect(ps.body).toMatchObject({ orderStatus: "CONFIRMED", paymentStatus: "PENDING", provider: "COD" });
    });

    it("ignores client prices: unknown money fields are rejected, expectedTotal mismatch -> 422 PRICE_CHANGED", async () => {
      const p = await product("price-a", "999.00", 5);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      const injected = await place(agent, orderBody({ total: 1, items: [{ productId: p.id, unitPrice: 1 }] })).expect(400);
      expect(injected.body.code).toBe("VALIDATION_FAILED");
      const changed = await place(agent, orderBody({ expectedTotal: 10 })).expect(422);
      expect(changed.body.code).toBe("PRICE_CHANGED");
      expect(await stockOf(p.id)).toBe(5);
      const ok = await place(agent, orderBody({ expectedTotal: 1059 })).expect(201);
      expect(ok.body.items[0]).toMatchObject({ unitPrice: 999, quantity: 1, lineTotal: 999 });
    });

    it("requires an email for guests, an enabled payment method, a key and a non-empty cart", async () => {
      const p = await product("val-a", "100.00", 5);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      const noEmail = await place(agent, orderBody({ customer: { fullName: "নাম", phone: "01712345678" } })).expect(400);
      expect(noEmail.body.fieldErrors["customer.email"]).toBeDefined();
      const bkash = await place(agent, orderBody({ paymentMethod: "bkash" })).expect(422);
      expect(bkash.body.code).toBe("PAYMENT_METHOD_UNAVAILABLE");
      await place(agent, orderBody(), "short").expect(400);
      const empty = await place(t.agent(), orderBody()).expect(422);
      expect(empty.body.code).toBe("CART_EMPTY");
    });
  });

  describe("idempotency and concurrency", () => {
    it("replays the same order for the same key + body; 409 for a different body", async () => {
      const p = await product("idem-a", "200.00", 10);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      const key = randomUUID();
      const first = await place(agent, orderBody(), key).expect(201);
      const replay = await place(agent, orderBody(), key).expect(201);
      expect(replay.body.id).toBe(first.body.id);
      expect(await t.prisma.order.count({ where: { items: { some: { productId: p.id } } } })).toBe(1);
      expect(await stockOf(p.id)).toBe(9);
      const conflict = await place(agent, orderBody({ note: "অন্য" }), key).expect(409);
      expect(conflict.body.code).toBe("IDEMPOTENCY_CONFLICT");
    });

    it("two concurrent orders for the last unit: exactly one succeeds", async () => {
      const p = await product("last-unit", "500.00", 1);
      const [a1, a2] = [await guestWith([{ productId: p.id, quantity: 1 }]), await guestWith([{ productId: p.id, quantity: 1 }])];
      const results = await Promise.all([place(a1, orderBody()), place(a2, orderBody())]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(results.find((r) => r.status === 409)?.body.code).toBe("OUT_OF_STOCK");
      expect(await stockOf(p.id)).toBe(0);
      expect(await t.prisma.orderItem.count({ where: { productId: p.id } })).toBe(1);
    });

    it("coupon usage limit holds under concurrency", async () => {
      const p = await product("coupon-race", "1000.00", 10);
      const coupon = await t.prisma.coupon.create({ data: { code: "ONCE100", type: "FIXED", value: "100", usageLimit: 1 } });
      const agents = [
        await guestWith([{ productId: p.id, quantity: 1 }], "ONCE100"),
        await guestWith([{ productId: p.id, quantity: 1 }], "ONCE100"),
      ];
      const results = await Promise.all(
        agents.map((a, i) => place(a, orderBody({ customer: { ...customer, email: `race${i}@example.test` } }))),
      );
      const ok = results.filter((r) => r.status === 201);
      expect(ok).toHaveLength(1);
      expect(ok[0].body).toMatchObject({ discount: 100, couponCode: "ONCE100", total: 960 });
      expect(results.find((r) => r.status !== 201)?.body.code).toBe("COUPON_INVALID");
      expect((await t.prisma.coupon.findUniqueOrThrow({ where: { id: coupon.id } })).usedCount).toBe(1);
      expect(await t.prisma.couponRedemption.count({ where: { couponId: coupon.id } })).toBe(1);
      expect(await stockOf(p.id)).toBe(9);
    });
  });

  describe("customer orders", () => {
    let orderNumber: string;
    let productId: string;

    it("places, lists and reads own orders; others cannot see them", async () => {
      const p = await product("cust-a", "250.00", 4);
      productId = p.id;
      await fillCart(customerAgent, [{ productId: p.id, quantity: 2 }]);
      const res = await place(customerAgent, orderBody({ customer: { fullName: "গ্রাহক", phone: "01811111111" } })).expect(201);
      expect(res.body.accessToken).toBeUndefined();
      expect(res.body.customer.email).toBe("customer@example.test");
      orderNumber = res.body.orderNumber;
      const list = await customerAgent.get(`${API}/me/orders`).expect(200);
      expect(list.body.items.map((o: { orderNumber: string }) => o.orderNumber)).toContain(orderNumber);
      await customerAgent.get(`${API}/me/orders/${orderNumber}`).expect(200);
      await customerAgent.get(`${API}/orders/${orderNumber}`).expect(200);
      await support.get(`${API}/me/orders/${orderNumber}`).expect(404);
      await t.http().get(`${API}/me/orders`).expect(401);
    });

    it("cancel restocks; second cancel is refused", async () => {
      const res = await customerAgent.post(`${API}/me/orders/${orderNumber}/cancel`).send({ reason: "মত পরিবর্তন" }).expect(200);
      expect(res.body).toMatchObject({ status: "CANCELLED", paymentStatus: "CANCELLED", cancellable: false });
      expect(await stockOf(productId)).toBe(4);
      const again = await customerAgent.post(`${API}/me/orders/${orderNumber}/cancel`).send({}).expect(409);
      expect(again.body.code).toBe("INVALID_STATUS_TRANSITION");
    });

    it("attaches guest orders only to a VERIFIED matching email on login", async () => {
      const p = await product("claim-a", "100.00", 5);
      const g = await place(
        await guestWith([{ productId: p.id, quantity: 1 }]),
        orderBody({ customer: { ...customer, email: "claimer@example.test" } }),
      ).expect(201);
      const u = await makeUser("claimer@example.test", "customer", false);
      const unverified = await login("claimer@example.test");
      expect((await unverified.get(`${API}/me/orders`).expect(200)).body.total).toBe(0);
      await t.prisma.user.update({ where: { id: u.id }, data: { emailVerifiedAt: new Date() } });
      await login("claimer@example.test");
      const owner = await t.prisma.order.findUniqueOrThrow({ where: { orderNumber: g.body.orderNumber } });
      expect(owner.userId).toBe(u.id);
      expect(owner.guestAccessTokenHash).toBeNull();
    });
  });

  describe("sandbox payments", () => {
    async function sandboxOrder(slug: string) {
      const p = await product(slug, "700.00", 5);
      const res = await place(await guestWith([{ productId: p.id, quantity: 1 }]), orderBody({ paymentMethod: "sandbox" })).expect(201);
      expect(res.body).toMatchObject({ status: "PENDING_PAYMENT", paymentStatus: "PENDING", nextAction: "PAY", total: 760 });
      return res.body as { orderNumber: string; accessToken: string };
    }
    const initiate = (o: { orderNumber: string; accessToken: string }) =>
      t
        .agent()
        .post(`${API}/payments/initiate`)
        .set("Idempotency-Key", randomUUID())
        .set("x-order-token", o.accessToken)
        .send({ orderNumber: o.orderNumber });
    const parse = (url: string) => {
      const m = /sandbox\/([0-9a-f-]{36})\?token=(.+)$/.exec(url) as RegExpExecArray;
      return { paymentId: m[1], token: decodeURIComponent(m[2]) };
    };

    it("pay via the hosted page -> signed webhook -> PAID + CONFIRMED", async () => {
      const o = await sandboxOrder("sbx-pay");
      await t
        .agent()
        .post(`${API}/payments/initiate`)
        .set("Idempotency-Key", randomUUID())
        .send({ orderNumber: o.orderNumber })
        .expect(404);
      const init = await initiate(o).expect(200);
      expect(init.body).toMatchObject({ provider: "SANDBOX", status: "PENDING" });
      expect(init.body.redirectUrl).toMatch(/^\/api\/v1\/payments\/sandbox\/[0-9a-f-]{36}\?token=/);
      const page = await t.http().get(init.body.redirectUrl).expect(200);
      expect(page.text).toContain("সফল (success)");
      expect(page.text).toContain("ব্যর্থ (fail)");
      await t
        .http()
        .get(init.body.redirectUrl.replace(/token=[^&]+/, "token=bad"))
        .expect(404);

      const { paymentId, token } = parse(init.body.redirectUrl);
      const done = await t
        .agent()
        .post(`${API}/payments/sandbox/${paymentId}/complete`)
        .type("form")
        .send({ token, outcome: "success" })
        .expect(303);
      expect(done.headers.location).toBe(`http://localhost:3000/checkout/success?order=${o.orderNumber}`);
      const st = await t.http().get(`${API}/orders/${o.orderNumber}/payment-status`).set("x-order-token", o.accessToken).expect(200);
      expect(st.body).toMatchObject({ orderStatus: "CONFIRMED", paymentStatus: "PAID" });
      expect(await t.prisma.paymentEvent.count({ where: { paymentId, signatureValid: true } })).toBe(1);

      // Replaying the same signed provider event is a no-op (stored once by provider event id).
      const ev = await t.prisma.paymentEvent.findFirstOrThrow({ where: { paymentId } });
      const raw = JSON.stringify(ev.payload);
      const header = signPayload(SANDBOX_SECRET, raw, Math.floor(Date.now() / 1000));
      const dup = await t
        .http()
        .post(`${API}/payments/webhooks/sandbox`)
        .set(SANDBOX_SIGNATURE_HEADER, header)
        .set("content-type", "application/json")
        .send(raw)
        .expect(200);
      expect(dup.body).toMatchObject({ received: true, duplicate: true });
    });

    it("fail -> FAILED, retry re-initiates with a new attempt", async () => {
      const o = await sandboxOrder("sbx-fail");
      const init = await initiate(o).expect(200);
      const { paymentId, token } = parse(init.body.redirectUrl);
      await t.agent().post(`${API}/payments/sandbox/${paymentId}/complete`).type("form").send({ token, outcome: "fail" }).expect(303);
      const st = await t.http().get(`${API}/orders/${o.orderNumber}/payment-status`).set("x-order-token", o.accessToken).expect(200);
      expect(st.body).toMatchObject({ orderStatus: "PENDING_PAYMENT", paymentStatus: "FAILED", canRetry: true });
      const retry = await initiate(o).expect(200);
      expect(retry.body.status).toBe("PENDING");
      expect(retry.body.redirectUrl).not.toContain(paymentId);
      expect(await t.prisma.payment.count({ where: { order: { orderNumber: o.orderNumber } } })).toBe(2);
    });

    it("rejects forged webhooks and records them as unverified", async () => {
      const o = await sandboxOrder("sbx-forged");
      const { paymentId } = parse((await initiate(o).expect(200)).body.redirectUrl);
      const raw = JSON.stringify({
        id: `forged_${randomUUID()}`,
        type: "payment.succeeded",
        createdAt: new Date().toISOString(),
        data: { paymentId, providerRef: `sbx_${paymentId}`, status: "PAID", amountPaisa: 76000 },
      });
      const forged = signPayload("not-the-real-secret-000000", raw, Math.floor(Date.now() / 1000));
      const res = await t
        .http()
        .post(`${API}/payments/webhooks/sandbox`)
        .set(SANDBOX_SIGNATURE_HEADER, forged)
        .set("content-type", "application/json")
        .send(raw)
        .expect(400);
      expect(res.body.code).toBe("WEBHOOK_INVALID");
      await t.http().post(`${API}/payments/webhooks/sandbox`).set("content-type", "application/json").send(raw).expect(400);
      const order = await t.prisma.order.findUniqueOrThrow({ where: { orderNumber: o.orderNumber } });
      expect(order).toMatchObject({ status: "PENDING_PAYMENT", paymentStatus: "PENDING" });
      expect(await t.prisma.paymentEvent.count({ where: { signatureValid: false } })).toBeGreaterThanOrEqual(2);
      await t.http().post(`${API}/payments/webhooks/unknown`).send({}).expect(404);
    });

    it("a redirect with ?status=paid does not change payment state", async () => {
      const o = await sandboxOrder("sbx-redirect");
      await initiate(o).expect(200);
      const st = await t
        .http()
        .get(`${API}/orders/${o.orderNumber}/payment-status?status=paid`)
        .set("x-order-token", o.accessToken)
        .expect(200);
      expect(st.body.paymentStatus).toBe("PENDING");
    });
  });

  describe("tracking", () => {
    it("returns minimal data with a masked name; wrong phone and wrong number look the same; rate limited", async () => {
      const p = await product("track-a", "100.00", 5);
      const o = await place(await guestWith([{ productId: p.id, quantity: 1 }]), orderBody()).expect(201);
      const agent = t.agent();
      const ok = await agent
        .post(`${API}/orders/track`)
        .send({ orderNumber: o.body.orderNumber.toLowerCase(), phone: "+880 1712-345678" })
        .expect(200);
      expect(ok.body).toMatchObject({ orderNumber: o.body.orderNumber, status: "CONFIRMED", customerName: "র*** উ*****" });
      expect(JSON.stringify(ok.body)).not.toContain("01712345678");
      expect(ok.body.shippingAddress).toBeUndefined();
      const wrongPhone = await agent
        .post(`${API}/orders/track`)
        .send({ orderNumber: o.body.orderNumber, phone: "01999999999" })
        .expect(404);
      const wrongNumber = await agent
        .post(`${API}/orders/track`)
        .send({ orderNumber: "KB-000000-222222", phone: "01712345678" })
        .expect(404);
      expect(wrongPhone.body.message).toBe(wrongNumber.body.message);
      let limited;
      for (let i = 0; i < 10; i++) {
        limited = await agent.post(`${API}/orders/track`).send({ orderNumber: "KB-000000-222222", phone: "01712345678" });
        if (limited.status === 429) break;
      }
      expect(limited?.status).toBe(429);
      expect(limited?.headers["retry-after"]).toBeDefined();
    });
  });

  describe("admin order management", () => {
    let orderNumber: string;

    beforeAll(async () => {
      const p = await product("admin-a", "1200.00", 5);
      orderNumber = (
        await place(
          await guestWith([{ productId: p.id, quantity: 1 }]),
          orderBody({ customer: { ...customer, email: "adminflow@example.test" } }),
        ).expect(201)
      ).body.orderNumber;
    });

    it("enforces 401/403", async () => {
      await t.http().get(`${API}/admin/orders`).expect(401);
      await customerAgent.get(`${API}/admin/orders`).expect(403);
      await support.get(`${API}/admin/orders`).expect(200);
      await support.post(`${API}/admin/orders/${orderNumber}/status`).send({ status: "PROCESSING" }).expect(403);
      await support.get(`${API}/admin/payments`).expect(403);
      await support.post(`${API}/admin/orders/${orderNumber}/refunds`).send({ amount: 1, reason: "xxx" }).expect(403);
    });

    it("lists with filters", async () => {
      const res = await admin.get(`${API}/admin/orders?status=CONFIRMED&q=adminflow`).expect(200);
      expect(res.body.items).toHaveLength(1);
      expect(res.body.items[0]).toMatchObject({ orderNumber, allowedTransitions: ["PROCESSING", "CANCELLED"] });
      await admin.get(`${API}/admin/orders?status=BOGUS`).expect(400);
      const payments = await admin.get(`${API}/admin/payments?provider=COD`).expect(200);
      expect(payments.body.total).toBeGreaterThan(0);
    });

    it("walks the state machine with history + audit; forbidden transitions -> 409", async () => {
      const skip = await admin.post(`${API}/admin/orders/${orderNumber}/status`).send({ status: "SHIPPED" }).expect(409);
      expect(skip.body.code).toBe("INVALID_STATUS_TRANSITION");
      await admin.post(`${API}/admin/orders/${orderNumber}/status`).send({ status: "PROCESSING", note: "প্যাকিং" }).expect(200);
      await admin.post(`${API}/admin/orders/${orderNumber}/status`).send({ status: "SHIPPED" }).expect(200);
      await admin.post(`${API}/admin/orders/${orderNumber}/cancel`).send({ reason: "late" }).expect(409);
      const delivered = await admin.post(`${API}/admin/orders/${orderNumber}/status`).send({ status: "DELIVERED" }).expect(200);
      expect(delivered.body).toMatchObject({ status: "DELIVERED", paymentStatus: "PAID" });
      expect(delivered.body.timeline.map((h: { status: string }) => h.status)).toEqual(["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"]);
      expect(await t.prisma.auditLog.count({ where: { action: "order.status_change" } })).toBe(3);
      await admin.post(`${API}/admin/orders/${orderNumber}/status`).send({ status: "PROCESSING" }).expect(409);
    });

    it("validates refund amounts and records COD refunds manually", async () => {
      const over = await admin.post(`${API}/admin/orders/${orderNumber}/refunds`).send({ amount: 999999, reason: "test" }).expect(422);
      expect(over.body.code).toBe("REFUND_INVALID");
      const part = await admin.post(`${API}/admin/orders/${orderNumber}/refunds`).send({ amount: 200, reason: "আংশিক ফেরত" }).expect(201);
      expect(part.body).toMatchObject({ paymentStatus: "PARTIALLY_REFUNDED" });
      expect(part.body.refunds[0]).toMatchObject({ amount: 200, status: "SUCCEEDED" });
      const rest = await admin.post(`${API}/admin/orders/${orderNumber}/refunds`).send({ amount: 1060, reason: "বাকি ফেরত" }).expect(201);
      expect(rest.body.paymentStatus).toBe("REFUNDED");
      await admin.post(`${API}/admin/orders/${orderNumber}/refunds`).send({ amount: 1, reason: "আরও" }).expect(422);
    });

    it("refuses to confirm an unpaid prepaid order manually", async () => {
      const p = await product("admin-prepaid", "300.00", 5);
      const o = await place(await guestWith([{ productId: p.id, quantity: 1 }]), orderBody({ paymentMethod: "sandbox" })).expect(201);
      const res = await admin.post(`${API}/admin/orders/${o.body.orderNumber}/status`).send({ status: "CONFIRMED" }).expect(409);
      expect(res.body.code).toBe("PAYMENT_REQUIRED");
    });

    it("refunds a paid sandbox order through the provider when it is cancelled", async () => {
      const p = await product("sbx-cancel", "400.00", 5);
      const o = await place(await guestWith([{ productId: p.id, quantity: 1 }]), orderBody({ paymentMethod: "sandbox" })).expect(201);
      const init = await t
        .agent()
        .post(`${API}/payments/initiate`)
        .set("Idempotency-Key", randomUUID())
        .set("x-order-token", o.body.accessToken)
        .send({ orderNumber: o.body.orderNumber })
        .expect(200);
      const m = /sandbox\/([0-9a-f-]{36})\?token=(.+)$/.exec(init.body.redirectUrl) as RegExpExecArray;
      await t
        .agent()
        .post(`${API}/payments/sandbox/${m[1]}/complete`)
        .type("form")
        .send({ token: decodeURIComponent(m[2]), outcome: "success" })
        .expect(303);
      const res = await admin.post(`${API}/admin/orders/${o.body.orderNumber}/cancel`).send({ reason: "স্টক সমস্যা" }).expect(200);
      expect(res.body).toMatchObject({ status: "CANCELLED", paymentStatus: "REFUNDED" });
      expect(res.body.refunds[0]).toMatchObject({ amount: 460, status: "SUCCEEDED" });
      expect(await stockOf(p.id)).toBe(5);
      const rec = await admin.post(`${API}/admin/payments/${m[1]}/reconcile`).send({}).expect(200);
      expect(rec.body).toMatchObject({ local: "REFUNDED", match: true });
    });

    it("expires unpaid prepaid orders and releases stock", async () => {
      const p = await product("expire-a", "300.00", 2);
      const o = await place(await guestWith([{ productId: p.id, quantity: 2 }]), orderBody({ paymentMethod: "sandbox" })).expect(201);
      await t.prisma.order.update({
        where: { orderNumber: o.body.orderNumber },
        data: { placedAt: new Date(Date.now() - 2 * 60 * 60_000) },
      });
      const res = await admin.post(`${API}/admin/orders/expire-unpaid`).send({}).expect(200);
      expect(res.body.cancelled).toContain(o.body.orderNumber);
      expect(await stockOf(p.id)).toBe(2);
    });
  });
});
