/**
 * Manual wallet payments e2e: bKash / Nagad / Rocket "send money" (no gateway) and the COD delivery-charge advance.
 * Run: DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_test_wallets npx jest --config test/jest-e2e.config.cjs --runInBand test/manual-wallets.e2e-spec.ts
 */
import { hash } from "@node-rs/argon2";
import { randomUUID } from "node:crypto";
import type TestAgent from "supertest/lib/agent";
import { seedReference } from "../prisma/seed";
import { OrdersService } from "../src/modules/orders/orders.service";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const API = "/api/v1";
const PASSWORD = "Test-pass-1234";

const address = {
  fullName: "রহিম উদ্দিন",
  phone: "01712345678",
  division: "ঢাকা",
  district: "ঢাকা",
  upazila: "ধানমন্ডি",
  addressLine: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
};
const customer = { fullName: "রহিম উদ্দিন", phone: "01712345678", email: "guest1@example.test" };

describe("manual wallet payments (e2e)", () => {
  let t: TestApp;
  let admin: TestAgent;
  let support: TestAgent;
  let categoryId: string;
  let trxCounter = 0;
  const trx = () => `TRX${String(++trxCounter).padStart(7, "0")}`;

  async function makeUser(email: string, roleName: string) {
    const passwordHash = await hash(PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
    const role = await t.prisma.role.findUniqueOrThrow({ where: { name: roleName } });
    return t.prisma.user.create({
      data: {
        email,
        fullName: `${roleName} user`,
        phone: "01811111111",
        passwordHash,
        emailVerifiedAt: new Date(),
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
  async function guestWith(lines: Array<{ productId: string; quantity: number }>) {
    const agent = t.agent();
    for (const l of lines) await agent.post(`${API}/cart/items`).send({ productId: l.productId, quantity: l.quantity }).expect(200);
    return agent;
  }
  const orderBody = (extra: Record<string, unknown> = {}) => ({
    customer,
    shippingAddress: address,
    shippingMethodId: "standard",
    paymentMethod: "cod",
    ...extra,
  });
  const place = (agent: TestAgent, body: object) => agent.post(`${API}/orders`).set("Idempotency-Key", randomUUID()).send(body);
  const setSettings = (body: object) => admin.put(`${API}/admin/settings`).send(body);
  const methods = async () => {
    const res = await t.http().get(`${API}/payments/methods`).expect(200);
    return Object.fromEntries(res.body.map((m: { method: string }) => [m.method, m])) as Record<
      string,
      Record<string, unknown> & { advance?: { mode: string; wallets: Array<{ method: string }> }; manual?: { receiver: string } }
    >;
  };

  beforeAll(async () => {
    t = await createTestApp({
      env: {
        PAYMENT_SANDBOX_ENABLED: "false",
        THROTTLE_ORDER_LIMIT: "10000",
        ORDER_CONTACT_LIMIT: "10000",
        THROTTLE_CART_CREATE_LIMIT: "10000",
      },
    });
    await truncateAll(t.prisma);
    await seedReference(t.prisma);
    await t.prisma.businessSetting.upsert({
      where: { key: "orderMaxOpenPerPhone" },
      create: { key: "orderMaxOpenPerPhone", value: 50, isPublic: false },
      update: { value: 50 },
    });
    categoryId = (await t.prisma.category.create({ data: { slug: "test-cat", name: "টেস্ট" } })).id;
    await makeUser("admin@example.test", "admin");
    await makeUser("support@example.test", "support");
    admin = await login("admin@example.test");
    support = await login("support@example.test");
  });

  afterAll(async () => {
    await t?.close();
  });

  describe("owner settings", () => {
    it("offers a wallet only after the owner enters its number, and validates the number", async () => {
      const before = await methods();
      expect(before.bkash).toMatchObject({ enabled: false, reason: "NOT_CONFIGURED" });
      expect(before.rocket).toMatchObject({ enabled: false });
      expect(before.cod.advance).toBeUndefined();

      const bad = await setSettings({ walletBkashNumber: "12345" }).expect(400);
      expect(bad.body.fieldErrors.walletBkashNumber).toBeTruthy();
      await support.put(`${API}/admin/settings`).send({ walletBkashNumber: "01712345678" }).expect(403);

      await setSettings({ walletBkashNumber: "01712345678", walletNagadNumber: "01812345678", walletRocketNumber: "017123456789" }).expect(
        200,
      );
      const after = await methods();
      expect(after.bkash).toMatchObject({ enabled: true, manual: { receiver: "01712345678", accountType: "personal" } });
      expect(after.nagad.manual?.receiver).toBe("01812345678");
      expect(after.rocket.manual?.receiver).toBe("017123456789");
      expect(Object.keys(after).slice(0, 4)).toEqual(["cod", "bkash", "nagad", "rocket"]);

      await setSettings({ walletNagadNumber: "" }).expect(200);
      expect((await methods()).nagad).toMatchObject({ enabled: false });
      await setSettings({ walletNagadNumber: "01812345678" }).expect(200);
    });
  });

  describe("full payment by send money", () => {
    it("needs a proof, refuses a bad TrxID format and an unconfigured method", async () => {
      const p = await product("w-a", "500.00", 10);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      const none = await place(agent, orderBody({ paymentMethod: "bkash" })).expect(400);
      expect(none.body.fieldErrors["proof.trxId"]).toBeTruthy();
      const badTrx = await place(agent, orderBody({ paymentMethod: "bkash", proof: { senderNumber: "01712345678", trxId: "no" } })).expect(
        400,
      );
      expect(badTrx.body.fieldErrors["proof.trxId"]).toBeTruthy();
      const badNum = await place(agent, orderBody({ paymentMethod: "bkash", proof: { senderNumber: "123", trxId: "ABCDEF1234" } })).expect(
        400,
      );
      expect(badNum.body.fieldErrors["proof.senderNumber"]).toBeTruthy();
      await setSettings({ walletRocketNumber: "" }).expect(200);
      const off = await place(
        agent,
        orderBody({ paymentMethod: "rocket", proof: { senderNumber: "01712345678", trxId: "ABCDEF1234" } }),
      ).expect(422);
      expect(off.body.code).toBe("PAYMENT_METHOD_UNAVAILABLE");
      await setSettings({ walletRocketNumber: "017123456789" }).expect(200);
      expect(await t.prisma.order.count()).toBe(0);
    });

    it("places a bKash order: PENDING_PAYMENT, proof SUBMITTED, stock held, no further browser step, TrxID can be used once", async () => {
      const p = await product("w-b", "500.00", 10);
      const agent = await guestWith([{ productId: p.id, quantity: 2 }]);
      const id = trx();
      const res = await place(
        agent,
        orderBody({ paymentMethod: "bkash", proof: { senderNumber: "017 1234-5678", trxId: ` ${id.toLowerCase()} ` } }),
      ).expect(201);
      expect(res.body).toMatchObject({
        status: "PENDING_PAYMENT",
        paymentStatus: "PENDING",
        paymentMethod: "bkash",
        nextAction: null,
        total: 1060,
      });
      expect(res.body.paymentProofs).toHaveLength(1);
      expect(res.body.paymentProofs[0]).toMatchObject({
        purpose: "FULL_PAYMENT",
        wallet: "BKASH",
        amount: 1060,
        trxId: id,
        senderNumber: "01712345678",
        receiverNumber: "01712345678",
        status: "SUBMITTED",
      });
      expect((await t.prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(8);
      const pay = await t.prisma.payment.findFirstOrThrow({ where: { order: { orderNumber: res.body.orderNumber } } });
      expect(pay).toMatchObject({ provider: "BKASH", status: "PENDING", providerReference: id });

      // The payment page has nothing to start for a manual wallet.
      const init = await agent
        .post(`${API}/payments/initiate`)
        .set("Idempotency-Key", randomUUID())
        .set("x-order-token", res.body.accessToken)
        .send({ orderNumber: res.body.orderNumber })
        .expect(200);
      expect(init.body).toMatchObject({ provider: "BKASH", status: "PENDING" });
      expect(init.body.redirectUrl).toBeUndefined();
      expect((await t.prisma.payment.findUniqueOrThrow({ where: { id: pay.id } })).providerReference).toBe(id);

      // Same TrxID again: refused on bKash, fine on another wallet (ids are per wallet).
      const p2 = await product("w-b2", "500.00", 10);
      const agent2 = await guestWith([{ productId: p2.id, quantity: 1 }]);
      const dup = await place(agent2, orderBody({ paymentMethod: "bkash", proof: { senderNumber: "01712345678", trxId: id } })).expect(409);
      expect(dup.body.code).toBe("TRX_ALREADY_USED");
      expect((await t.prisma.product.findUniqueOrThrow({ where: { id: p2.id } })).stock).toBe(10);
      await place(agent2, orderBody({ paymentMethod: "nagad", proof: { senderNumber: "01712345678", trxId: id } })).expect(201);
    });

    it("admin verifies: payment PAID, order CONFIRMED, proof VERIFIED; a second verify is refused; support cannot verify", async () => {
      const p = await product("w-c", "400.00", 10);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      const res = await place(agent, orderBody({ paymentMethod: "nagad", proof: { senderNumber: "01712345678", trxId: trx() } })).expect(
        201,
      );
      const proofId = res.body.paymentProofs[0].id;

      const listed = await admin.get(`${API}/admin/orders?proof=SUBMITTED`).expect(200);
      expect(listed.body.items.map((o: { orderNumber: string }) => o.orderNumber)).toContain(res.body.orderNumber);
      const overview = await admin.get(`${API}/admin/dashboard/overview`).expect(200);
      expect(overview.body.inbox.paymentProofs).toBeGreaterThanOrEqual(1);

      await support.post(`${API}/admin/payments/proofs/${proofId}/verify`).expect(403);
      await t.http().post(`${API}/admin/payments/proofs/${proofId}/verify`).expect(401);
      const ok = await admin.post(`${API}/admin/payments/proofs/${proofId}/verify`).expect(200);
      expect(ok.body).toMatchObject({ status: "VERIFIED" });
      const order = await admin.get(`${API}/admin/orders/${res.body.orderNumber}`).expect(200);
      expect(order.body).toMatchObject({ status: "CONFIRMED", paymentStatus: "PAID" });
      expect(order.body.paymentProofs[0].status).toBe("VERIFIED");
      expect(order.body.timeline.some((h: { note: string | null }) => h.note?.includes("সেন্ড মানি"))).toBe(true);
      await admin.post(`${API}/admin/payments/proofs/${proofId}/verify`).expect(409);
      await admin.post(`${API}/admin/payments/proofs/${proofId}/reject`).send({}).expect(409);
      expect(await t.prisma.auditLog.count({ where: { action: "payment.proof.verify", entityId: proofId } })).toBe(1);
    });

    it("admin rejects: payment FAILED, the customer sends a new TrxID, staff verify it", async () => {
      const p = await product("w-d", "400.00", 10);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      const res = await place(agent, orderBody({ paymentMethod: "bkash", proof: { senderNumber: "01712345678", trxId: trx() } })).expect(
        201,
      );
      const token = res.body.accessToken as string;
      const first = res.body.paymentProofs[0].id as string;

      const rejected = await admin.post(`${API}/admin/payments/proofs/${first}/reject`).send({ note: "TrxID পাওয়া যায়নি" }).expect(200);
      expect(rejected.body).toMatchObject({ status: "REJECTED", reviewNote: "TrxID পাওয়া যায়নি" });
      const status = await t.http().get(`${API}/orders/${res.body.orderNumber}/payment-status`).set("x-order-token", token).expect(200);
      expect(status.body).toMatchObject({ paymentStatus: "FAILED", canRetry: true, proofStatus: "REJECTED" });

      // Wrong format, reused id, then a good one.
      await t
        .http()
        .post(`${API}/payments/proof`)
        .set("x-order-token", token)
        .send({ orderNumber: res.body.orderNumber, senderNumber: "01712345678", trxId: "x" })
        .expect(400);
      const again = await t
        .http()
        .post(`${API}/payments/proof`)
        .set("x-order-token", token)
        .send({ orderNumber: res.body.orderNumber, senderNumber: "01712345678", trxId: trx() })
        .expect(200);
      expect(again.body.paymentProofs).toHaveLength(2);
      expect(again.body.paymentProofs[1].status).toBe("SUBMITTED");
      // A second proof while one waits is refused, and a stranger cannot send one.
      await t
        .http()
        .post(`${API}/payments/proof`)
        .set("x-order-token", token)
        .send({ orderNumber: res.body.orderNumber, senderNumber: "01712345678", trxId: trx() })
        .expect(409);
      await t
        .http()
        .post(`${API}/payments/proof`)
        .send({ orderNumber: res.body.orderNumber, senderNumber: "01712345678", trxId: trx() })
        .expect(404);

      await admin.post(`${API}/admin/payments/proofs/${again.body.paymentProofs[1].id}/verify`).expect(200);
      const order = await admin.get(`${API}/admin/orders/${res.body.orderNumber}`).expect(200);
      expect(order.body).toMatchObject({ status: "CONFIRMED", paymentStatus: "PAID" });
      expect(order.body.payments).toHaveLength(2);
    });

    it("is not auto-cancelled while staff have not checked the TrxID, but is released after a day", async () => {
      const p = await product("w-e", "400.00", 5);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      const res = await place(agent, orderBody({ paymentMethod: "bkash", proof: { senderNumber: "01712345678", trxId: trx() } })).expect(
        201,
      );
      const orders = t.app.get(OrdersService);
      const soon = await orders.expireUnpaid(new Date(Date.now() + 2 * 3_600_000));
      expect(soon.cancelled).not.toContain(res.body.orderNumber);
      const late = await orders.expireUnpaid(new Date(Date.now() + 25 * 3_600_000));
      expect(late.cancelled).toContain(res.body.orderNumber);
      expect((await t.prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(5);
    });
  });

  describe("cash on delivery with the delivery charge paid in advance", () => {
    it("is off by default, then required once the owner turns it on", async () => {
      const p = await product("a-a", "500.00", 20);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      await place(agent, orderBody()).expect(201); // advance off: plain COD

      await setSettings({ codAdvanceMode: "delivery" }).expect(200);
      const m = await methods();
      expect(m.cod.advance).toMatchObject({ mode: "delivery" });
      expect(m.cod.advance?.wallets.map((w: { method: string }) => w.method)).toEqual(["bkash", "nagad", "rocket"]);

      const agent2 = await guestWith([{ productId: p.id, quantity: 1 }]);
      const missing = await place(agent2, orderBody()).expect(400);
      expect(missing.body.code).toBe("ADVANCE_REQUIRED");
      expect(missing.body.details.advanceAmount).toBe(60);
      const noWallet = await place(agent2, orderBody({ proof: { senderNumber: "01712345678", trxId: trx() } })).expect(400);
      expect(noWallet.body.code).toBe("ADVANCE_REQUIRED");

      const res = await place(agent2, orderBody({ proof: { wallet: "nagad", senderNumber: "01712345678", trxId: trx() } })).expect(201);
      expect(res.body).toMatchObject({ status: "CONFIRMED", paymentMethod: "cod", nextAction: null, total: 560 });
      expect(res.body.paymentProofs[0]).toMatchObject({ purpose: "DELIVERY_ADVANCE", wallet: "NAGAD", amount: 60, status: "SUBMITTED" });

      // Staff verification only marks the advance; the cash order itself stays unpaid until delivery.
      await admin.post(`${API}/admin/payments/proofs/${res.body.paymentProofs[0].id}/verify`).expect(200);
      const order = await admin.get(`${API}/admin/orders/${res.body.orderNumber}`).expect(200);
      expect(order.body).toMatchObject({ status: "CONFIRMED", paymentStatus: "PENDING" });
      expect(order.body.paymentProofs[0].status).toBe("VERIFIED");
    });

    it("asks for nothing when delivery is free or the customer picks the store up", async () => {
      const p = await product("a-b", "800.00", 20);
      const big = await guestWith([{ productId: p.id, quantity: 2 }]); // 1600 >= free-delivery threshold
      const free = await place(big, orderBody()).expect(201);
      expect(free.body).toMatchObject({ shipping: 0, paymentProofs: [] });
      const pick = await guestWith([{ productId: p.id, quantity: 1 }]);
      const pickup = await place(pick, orderBody({ shippingMethodId: "pickup" })).expect(201);
      expect(pickup.body).toMatchObject({ shipping: 0, paymentProofs: [] });
    });

    it("lets the customer resend a rejected advance, and plain COD is not offered an advance without any wallet number", async () => {
      const p = await product("a-c", "500.00", 20);
      const agent = await guestWith([{ productId: p.id, quantity: 1 }]);
      const res = await place(agent, orderBody({ proof: { wallet: "bkash", senderNumber: "01712345678", trxId: trx() } })).expect(201);
      await admin.post(`${API}/admin/payments/proofs/${res.body.paymentProofs[0].id}/reject`).send({ note: "পাওয়া যায়নি" }).expect(200);
      const noWallet = await t
        .http()
        .post(`${API}/payments/proof`)
        .set("x-order-token", res.body.accessToken)
        .send({ orderNumber: res.body.orderNumber, senderNumber: "01712345678", trxId: trx() })
        .expect(400);
      expect(noWallet.body.fieldErrors["proof.wallet"]).toBeTruthy();
      const again = await t
        .http()
        .post(`${API}/payments/proof`)
        .set("x-order-token", res.body.accessToken)
        .send({ orderNumber: res.body.orderNumber, wallet: "rocket", senderNumber: "017123456789", trxId: trx() })
        .expect(200);
      expect(again.body.paymentProofs[1]).toMatchObject({ purpose: "DELIVERY_ADVANCE", wallet: "ROCKET", status: "SUBMITTED", amount: 60 });

      await setSettings({ walletBkashNumber: "", walletNagadNumber: "", walletRocketNumber: "" }).expect(200);
      expect((await methods()).cod.advance).toBeUndefined();
      const agent2 = await guestWith([{ productId: p.id, quantity: 1 }]);
      await place(agent2, orderBody()).expect(201);
    });
  });
});
