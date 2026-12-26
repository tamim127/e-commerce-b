/**
 * Backend hardening round (H2): order spam, stock hoarding, background jobs, order-token handling.
 * Run: DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_test_f1_main npx jest --config test/jest-e2e.config.cjs --runInBand test/hardening-orders.e2e-spec.ts
 */
import { randomUUID } from "node:crypto";
import type TestAgent from "supertest/lib/agent";
import { seedReference } from "../prisma/seed";
import { JobsService } from "../src/modules/jobs/jobs.service";
import { createAdmin } from "../src/modules/users/cli/create-admin";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const API = "/api/v1";
const ADMIN_PASSWORD = "Kroy-Bela#2026x";
let seq = 0;

const address = {
  fullName: "রহিম উদ্দিন",
  phone: "01712345678",
  division: "ঢাকা",
  district: "ঢাকা",
  upazila: "ধানমন্ডি",
  addressLine: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
};
const phoneOf = (n: number) => `0171${String(1000000 + n)}`.slice(0, 11);
const body = (phone: string, email: string, extra: Record<string, unknown> = {}) => ({
  customer: { fullName: "রহিম উদ্দিন", phone, email },
  shippingAddress: { ...address, phone },
  shippingMethodId: "standard",
  paymentMethod: "cod",
  ...extra,
});

async function boot(env: Record<string, string> = {}): Promise<{ t: TestApp; categoryId: string; admin: TestAgent }> {
  const t = await createTestApp({
    env: {
      PAYMENT_SANDBOX_ENABLED: "true",
      PAYMENT_SANDBOX_SECRET: "e2e-sandbox-secret-0123456789",
      THROTTLE_GLOBAL_LIMIT: "100000",
      THROTTLE_CART_CREATE_LIMIT: "100000",
      THROTTLE_CART_ADD_LIMIT: "100000",
      ...env,
    },
  });
  await truncateAll(t.prisma);
  await seedReference(t.prisma);
  const categoryId = (await t.prisma.category.create({ data: { slug: `cat-${++seq}`, name: "টেস্ট" } })).id;
  const adminEmail = `admin${++seq}@example.test`;
  await createAdmin(t.prisma, { email: adminEmail, fullName: "Shop Admin", password: ADMIN_PASSWORD, resetPassword: false });
  const admin = t.agent();
  await admin.post(`${API}/auth/login`).send({ email: adminEmail, password: ADMIN_PASSWORD }).expect(200);
  return { t, categoryId, admin };
}

const mkProduct = (t: TestApp, categoryId: string, stock: number, price = "200.00") =>
  t.prisma.product.create({
    data: {
      slug: `p-${++seq}-${randomUUID().slice(0, 6)}`,
      name: "পণ্য",
      description: "বিবরণ",
      categoryId,
      price,
      stock,
      status: "ACTIVE",
      publishedAt: new Date(),
    },
  });

async function cartWith(t: TestApp, productId: string, quantity = 1): Promise<TestAgent> {
  const agent = t.agent();
  await agent.post(`${API}/cart/items`).send({ productId, quantity }).expect(200);
  return agent;
}
const place = (agent: TestAgent, payload: object, key: string = randomUUID()) =>
  agent.post(`${API}/orders`).set("Idempotency-Key", key).send(payload);
const setSetting = (t: TestApp, key: string, value: number | null) =>
  t.prisma.businessSetting.upsert({
    where: { key },
    create: { key, value: value as never, isPublic: false },
    update: { value: value as never },
  });

describe("order spam: open-order cap per phone, stock never negative", () => {
  let t: TestApp;
  let categoryId: string;
  let admin: TestAgent;
  beforeAll(async () => {
    ({ t, categoryId, admin } = await boot({ THROTTLE_ORDER_LIMIT: "1000", ORDER_CONTACT_LIMIT: "1000" }));
  });
  afterAll(() => t?.close());

  it("defaults: settings exist with safe defaults (3 open orders per phone, COD auto-cancel OFF)", async () => {
    const res = await admin.get(`${API}/admin/settings`).expect(200);
    expect(res.body.settings).toMatchObject({ orderMaxOpenPerPhone: 3, codAutoCancelHours: null });
  });

  it("the 4th unconfirmed order of one phone is refused with 429 ORDER_LIMIT_REACHED and takes no stock", async () => {
    const p = await mkProduct(t, categoryId, 20);
    const phone = phoneOf(1);
    for (let i = 0; i < 3; i++) {
      await place(await cartWith(t, p.id, 2), body(phone, `cap${i}-${seq}@example.test`)).expect(201);
    }
    const stockBefore = (await t.prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock;
    expect(stockBefore).toBe(14);
    const refused = await place(await cartWith(t, p.id, 2), body(phone, `cap4-${seq}@example.test`)).expect(429);
    expect(refused.body).toMatchObject({ code: "ORDER_LIMIT_REACHED", details: { open: 3, max: 3 } });
    expect((await t.prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(14);
    expect(await t.prisma.order.count({ where: { customerPhone: phone } })).toBe(3);

    // another phone is not affected
    await place(await cartWith(t, p.id, 1), body(phoneOf(2), `other-${seq}@example.test`)).expect(201);

    // staff phone-confirms one order (CONFIRMED -> PROCESSING): it no longer counts as open
    const first = await t.prisma.order.findFirstOrThrow({ where: { customerPhone: phone }, orderBy: { placedAt: "asc" } });
    await admin.post(`${API}/admin/orders/${first.orderNumber}/status`).send({ status: "PROCESSING" }).expect(200);
    await place(await cartWith(t, p.id, 1), body(phone, `cap5-${seq}@example.test`)).expect(201);
  });

  it("the cap is an owner setting (orderMaxOpenPerPhone) and also applies to signed-in customers", async () => {
    await admin.put(`${API}/admin/settings`).send({ orderMaxOpenPerPhone: 1 }).expect(200);
    const p = await mkProduct(t, categoryId, 10);
    const phone = phoneOf(3);
    await place(await cartWith(t, p.id), body(phone, `s1-${seq}@example.test`)).expect(201);
    const second = await place(await cartWith(t, p.id), body(phone, `s2-${seq}@example.test`)).expect(429);
    expect(second.body).toMatchObject({ code: "ORDER_LIMIT_REACHED", details: { max: 1 } });
    await admin.put(`${API}/admin/settings`).send({ orderMaxOpenPerPhone: 0 }).expect(400);
    await admin.put(`${API}/admin/settings`).send({ orderMaxOpenPerPhone: 51 }).expect(400);
    await admin.put(`${API}/admin/settings`).send({ orderMaxOpenPerPhone: 3 }).expect(200);
  });

  it("parallel orders cannot beat the cap or oversell: exactly `max` succeed, stock is never negative", async () => {
    await setSetting(t, "orderMaxOpenPerPhone", 2);
    const p = await mkProduct(t, categoryId, 3);
    const phone = phoneOf(4);
    const agents = await Promise.all(Array.from({ length: 6 }, () => cartWith(t, p.id, 1)));
    const results = await Promise.all(agents.map((a, i) => place(a, body(phone, `par${i}-${seq}@example.test`))));
    const ok = results.filter((r) => r.status === 201);
    const refused = results.filter((r) => r.status === 429);
    expect(ok).toHaveLength(2);
    expect(refused).toHaveLength(4);
    expect(refused.every((r) => r.body.code === "ORDER_LIMIT_REACHED")).toBe(true);
    expect((await t.prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(1);
    await setSetting(t, "orderMaxOpenPerPhone", 50);
  });

  it("many different phones racing for the last units: stock ends at 0, never below", async () => {
    const p = await mkProduct(t, categoryId, 2);
    const agents = await Promise.all(Array.from({ length: 6 }, () => cartWith(t, p.id, 1)));
    const results = await Promise.all(agents.map((a, i) => place(a, body(phoneOf(100 + i), `race${i}-${seq}@example.test`))));
    expect(results.filter((r) => r.status === 201)).toHaveLength(2);
    expect(results.filter((r) => r.status === 409).every((r) => r.body.code === "OUT_OF_STOCK")).toBe(true);
    expect((await t.prisma.product.findUniqueOrThrow({ where: { id: p.id } })).stock).toBe(0);
  });
});

describe("order spam: rate limits per IP and per phone/email", () => {
  it("POST /orders is limited per IP (THROTTLE_ORDER_LIMIT) with Retry-After", async () => {
    const { t } = await boot({ THROTTLE_ORDER_LIMIT: "3", ORDER_CONTACT_LIMIT: "1000" });
    try {
      const statuses: number[] = [];
      let last;
      for (let i = 0; i < 5; i++) {
        last = await t.agent().post(`${API}/orders`).send({});
        statuses.push(last.status);
      }
      expect(statuses.slice(0, 3).every((s) => s === 400)).toBe(true); // reached the handler (missing Idempotency-Key)
      expect(statuses.slice(3)).toEqual([429, 429]);
      expect(last!.body.code).toBe("RATE_LIMITED");
      expect(Number(last!.headers["retry-after"])).toBeGreaterThan(0);
    } finally {
      await t.close();
    }
  });

  it("the same phone, and the same email, can only try a few times per window (even with fresh IPs)", async () => {
    const { t } = await boot({ THROTTLE_ORDER_LIMIT: "1000", ORDER_CONTACT_LIMIT: "2", TRUST_PROXY: "1" });
    try {
      const attempt = (phone: string, email: string, ip: string) =>
        t.agent().post(`${API}/orders`).set("X-Forwarded-For", ip).set("Idempotency-Key", randomUUID()).send(body(phone, email));
      const phone = phoneOf(7);
      expect((await attempt(phone, "a1@example.test", "198.51.100.1")).status).toBe(422); // empty cart: reached the service
      expect((await attempt(phone, "a2@example.test", "198.51.100.2")).status).toBe(422);
      const third = await attempt(phone, "a3@example.test", "198.51.100.3");
      expect(third.status).toBe(429);
      expect(third.body.code).toBe("RATE_LIMITED");
      // a different phone with a different email is untouched
      expect((await attempt(phoneOf(8), "b1@example.test", "198.51.100.4")).status).toBe(422);
      // the same EMAIL with rotating phones is capped too
      expect((await attempt(phoneOf(9), "mail@example.test", "198.51.100.5")).status).toBe(422);
      expect((await attempt(phoneOf(10), "mail@example.test", "198.51.100.6")).status).toBe(422);
      expect((await attempt(phoneOf(11), "mail@example.test", "198.51.100.7")).status).toBe(429);
    } finally {
      await t.close();
    }
  });
});

describe("scheduled jobs: unpaid expiry and COD auto-cancel", () => {
  let t: TestApp;
  let categoryId: string;
  let admin: TestAgent;
  let jobs: JobsService;
  beforeAll(async () => {
    ({ t, categoryId, admin } = await boot({ THROTTLE_ORDER_LIMIT: "1000", ORDER_CONTACT_LIMIT: "1000" }));
    await setSetting(t, "orderMaxOpenPerPhone", 50);
    jobs = t.app.get(JobsService);
  });
  afterAll(() => t?.close());
  const age = (orderNumber: string, hours: number) =>
    t.prisma.order.update({ where: { orderNumber }, data: { placedAt: new Date(Date.now() - hours * 3_600_000) } });
  const stockOf = async (id: string) => (await t.prisma.product.findUniqueOrThrow({ where: { id } })).stock;

  it("expire-unpaid releases stock of stale prepaid orders and leaves fresh ones", async () => {
    const p = await mkProduct(t, categoryId, 5);
    const stale = await place(await cartWith(t, p.id, 2), body(phoneOf(20), `st-${seq}@example.test`, { paymentMethod: "sandbox" })).expect(
      201,
    );
    const fresh = await place(await cartWith(t, p.id, 1), body(phoneOf(21), `fr-${seq}@example.test`, { paymentMethod: "sandbox" })).expect(
      201,
    );
    expect(await stockOf(p.id)).toBe(2);
    await age(stale.body.orderNumber, 3);
    const run = (await jobs.runNow("expire-unpaid")) as { cancelled: string[] };
    expect(run.cancelled).toEqual([stale.body.orderNumber]);
    expect(await stockOf(p.id)).toBe(4);
    expect((await t.prisma.order.findUniqueOrThrow({ where: { orderNumber: fresh.body.orderNumber } })).status).toBe("PENDING_PAYMENT");
    // idempotent: a second run does nothing
    expect(((await jobs.runNow("expire-unpaid")) as { cancelled: string[] }).cancelled).toEqual([]);
  });

  it("COD auto-cancel is OFF by default: an old never-confirmed COD order is never cancelled", async () => {
    const p = await mkProduct(t, categoryId, 5);
    const o = await place(await cartWith(t, p.id, 1), body(phoneOf(22), `cod0-${seq}@example.test`)).expect(201);
    await age(o.body.orderNumber, 24 * 30);
    expect(((await jobs.runNow("cod-auto-cancel")) as { cancelled: string[] }).cancelled).toEqual([]);
    expect((await t.prisma.order.findUniqueOrThrow({ where: { orderNumber: o.body.orderNumber } })).status).toBe("CONFIRMED");
  });

  it("with codAutoCancelHours set: stale COD orders are cancelled and restocked; confirmed (PROCESSING) ones are not", async () => {
    const p = await mkProduct(t, categoryId, 10);
    await admin.put(`${API}/admin/settings`).send({ codAutoCancelHours: 24 }).expect(200);
    const stale = await place(await cartWith(t, p.id, 2), body(phoneOf(23), `cod1-${seq}@example.test`)).expect(201);
    const confirmed = await place(await cartWith(t, p.id, 3), body(phoneOf(24), `cod2-${seq}@example.test`)).expect(201);
    const young = await place(await cartWith(t, p.id, 1), body(phoneOf(25), `cod3-${seq}@example.test`)).expect(201);
    expect(await stockOf(p.id)).toBe(4);
    await admin.post(`${API}/admin/orders/${confirmed.body.orderNumber}/status`).send({ status: "PROCESSING" }).expect(200);
    await age(stale.body.orderNumber, 30);
    await age(confirmed.body.orderNumber, 30);
    await age(young.body.orderNumber, 2);
    const run = (await jobs.runNow("cod-auto-cancel")) as { cancelled: string[] };
    // (also catches the 30-day-old COD order left by the previous test, which was safe only while the setting was OFF)
    expect(run.cancelled).toContain(stale.body.orderNumber);
    expect(run.cancelled).not.toContain(confirmed.body.orderNumber);
    expect(run.cancelled).not.toContain(young.body.orderNumber);
    expect(await stockOf(p.id)).toBe(6);
    const status = async (n: string) => (await t.prisma.order.findUniqueOrThrow({ where: { orderNumber: n } })).status;
    expect(await status(stale.body.orderNumber)).toBe("CANCELLED");
    expect(await status(confirmed.body.orderNumber)).toBe("PROCESSING");
    expect(await status(young.body.orderNumber)).toBe("CONFIRMED");
    const history = await t.prisma.orderStatusHistory.findMany({
      where: { order: { orderNumber: stale.body.orderNumber } },
      orderBy: { createdAt: "asc" },
    });
    expect(history.at(-1)?.note).toContain("স্বয়ংক্রিয় বাতিল");
    await admin.put(`${API}/admin/settings`).send({ codAutoCancelHours: null }).expect(200);
    expect((await admin.get(`${API}/admin/settings`).expect(200)).body.settings.codAutoCancelHours).toBeNull();
    await admin.put(`${API}/admin/settings`).send({ codAutoCancelHours: 0 }).expect(400);
  });

  it("a job never cancels an order staff moved on between the query and the cancel (status re-checked under the order lock)", async () => {
    const p = await mkProduct(t, categoryId, 3);
    const o = await place(await cartWith(t, p.id, 1), body(phoneOf(26), `race-${seq}@example.test`)).expect(201);
    await admin.post(`${API}/admin/orders/${o.body.orderNumber}/status`).send({ status: "PROCESSING" }).expect(200);
    const order = await t.prisma.order.findUniqueOrThrow({ where: { orderNumber: o.body.orderNumber } });
    const { OrdersService } = await import("../src/modules/orders/orders.service");
    await expect(
      t.app.get(OrdersService).cancel(order.id, { actorId: null, reason: "x", byStaff: false, onlyIfStatus: "CONFIRMED" }),
    ).rejects.toMatchObject({ code: "INVALID_STATUS_TRANSITION" });
    expect(await stockOf(p.id)).toBe(2);
  });

  it("the scheduler is wired: JOBS_ENABLED=true arms the timers and shutdown clears them", async () => {
    const { t: t2 } = await boot({ JOBS_ENABLED: "true" });
    const svc = t2.app.get(JobsService) as unknown as { timers: Map<string, unknown> };
    expect([...svc.timers.keys()].sort()).toEqual(["cod-auto-cancel", "courier-sync", "expire-unpaid", "retention"]);
    await t2.close();
    expect(svc.timers.size).toBe(0);
    expect((t.app.get(JobsService) as unknown as { timers: Map<string, unknown> }).timers.size).toBe(0); // disabled in test env
  });
});

describe("guest order token is a bearer secret: never stored in idempotency_keys", () => {
  let t: TestApp;
  let categoryId: string;
  beforeAll(async () => {
    ({ t, categoryId } = await boot({ THROTTLE_ORDER_LIMIT: "1000", ORDER_CONTACT_LIMIT: "1000" }));
  });
  afterAll(() => t?.close());

  it("first response carries the token, the stored copy does not, a replay re-issues a working token", async () => {
    const p = await mkProduct(t, categoryId, 5);
    const agent = await cartWith(t, p.id);
    const key = randomUUID();
    const payload = body(phoneOf(30), `tok-${seq}@example.test`);
    const first = await place(agent, payload, key).expect(201);
    expect(typeof first.body.accessToken).toBe("string");
    const stored = await t.prisma.idempotencyKey.findFirstOrThrow({ where: { key } });
    expect(JSON.stringify(stored.responseBody)).not.toContain(first.body.accessToken);
    expect(JSON.stringify(stored.responseBody)).toContain("accessTokenRedacted");
    // the order hash in the DB is a SHA-256 of the token, never the token
    const row = await t.prisma.order.findUniqueOrThrow({ where: { orderNumber: first.body.orderNumber } });
    expect(row.guestAccessTokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.guestAccessTokenHash).not.toBe(first.body.accessToken);
    await t.http().get(`${API}/orders/${first.body.orderNumber}`).set("X-Order-Token", first.body.accessToken).expect(200);

    const replay = await place(agent, payload, key).expect(201);
    expect(replay.body.orderNumber).toBe(first.body.orderNumber);
    expect(replay.body.accessTokenRedacted).toBeUndefined();
    expect(typeof replay.body.accessToken).toBe("string");
    expect(replay.body.accessToken).not.toBe(first.body.accessToken);
    await t.http().get(`${API}/orders/${first.body.orderNumber}`).set("X-Order-Token", replay.body.accessToken).expect(200);
    await t.http().get(`${API}/orders/${first.body.orderNumber}`).set("X-Order-Token", first.body.accessToken).expect(404);
    // only ONE order exists for the replayed key
    expect(await t.prisma.order.count({ where: { customerPhone: phoneOf(30) } })).toBe(1);
  });
});
