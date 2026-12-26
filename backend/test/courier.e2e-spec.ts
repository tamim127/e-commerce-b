/**
 * Courier parcels + live updates (e2e, real DB, real HTTP + Socket.IO). Couriers are in-test fakes: no network.
 * Steadfast is the REAL provider class with fake keys, to prove booking is refused before any HTTP call.
 * Run: DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_test_courier npx jest --config test/jest-e2e.config.cjs --runInBand test/courier.e2e-spec.ts
 */
import { hash } from "@node-rs/argon2";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { io, type Socket } from "socket.io-client";
import type TestAgent from "supertest/lib/agent";
import { seedReference } from "../prisma/seed";
import { CourierService } from "../src/modules/courier/courier.service";
import { REALTIME_PATH } from "../src/modules/courier/realtime.gateway";
import {
  CourierError,
  type CourierProvider,
  type CreatedParcel,
  type ParcelInput,
  type ParcelSnapshot,
} from "../src/modules/courier/providers/courier-provider";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const API = "/api/v1";
const PASSWORD = "Test-pass-1234";
const ORIGIN = "http://localhost:3000";
const REDX_WEBHOOK_TOKEN = "redx-webhook-token-0123456789abcdef";

/** Fake RedX: remembers parcels; tests set what the "courier" reports. */
class FakeRedx implements CourierProvider {
  readonly code = "REDX" as const;
  parcels = new Map<string, { input: ParcelInput; status: string; updates: ParcelSnapshot["updates"] }>();
  fetches = 0;
  cancelled: string[] = [];
  /** The real RedX sandbox returns the same tracking id for every parcel. */
  fixedId: string | null = null;
  sandbox = true;
  cancelFails = false;
  isConfigured() {
    return true;
  }
  canCreate() {
    return true;
  }
  isSandbox() {
    return this.sandbox;
  }
  async createParcel(input: ParcelInput): Promise<CreatedParcel> {
    const id = this.fixedId ?? `RX${this.parcels.size + 1}${randomUUID().slice(0, 6).toUpperCase()}`;
    this.parcels.set(id, {
      input,
      status: "pickup-pending",
      updates: [
        {
          messageEn: "Package is created successfully",
          messageBn: "পার্সেলটি সফল ভাবে প্লেস করা হয়েছে",
          courierStatus: null,
          at: new Date(),
        },
      ],
    });
    return { trackingId: id, consignmentId: null, courierStatus: "pickup-pending" };
  }
  async fetchParcel(ref: { trackingId: string }): Promise<ParcelSnapshot> {
    this.fetches++;
    const p = this.parcels.get(ref.trackingId);
    if (!p) throw new Error("unknown parcel");
    return { courierStatus: p.status, deliveryCharge: 60, updates: p.updates };
  }
  async cancelParcel(ref: { trackingId: string }) {
    if (this.cancelFails) throw new CourierError("UNAVAILABLE", "RedX এর সার্ভারে সমস্যা হচ্ছে।", 503);
    this.cancelled.push(ref.trackingId);
  }
  async listAreas() {
    return [{ id: 1, name: "Test Area", postCode: 1212, district: "Test District", division: "Test Division" }];
  }
  /** The courier moves the parcel on. */
  advance(trackingId: string, status: string, messageEn: string, messageBn: string) {
    const p = this.parcels.get(trackingId)!;
    p.status = status;
    p.updates = [...p.updates, { messageEn, messageBn, courierStatus: null, at: new Date(Date.now() + p.updates.length * 1000) }];
  }
}

describe("courier parcels and live tracking (e2e)", () => {
  let t: TestApp;
  let admin: TestAgent;
  let support: TestAgent;
  let customerAgent: TestAgent;
  let categoryId: string;
  let baseUrl: string;
  const redx = new FakeRedx();
  const sockets: Socket[] = [];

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
  async function placeOrder(agent: TestAgent = t.agent(), phone = "01712345678") {
    const p = await t.prisma.product.create({
      data: {
        slug: `p-${randomUUID().slice(0, 8)}`,
        name: "পণ্য",
        description: "বিবরণ",
        categoryId,
        price: "450.00",
        stock: 50,
        status: "ACTIVE",
        publishedAt: new Date(),
      },
    });
    await agent
      .post(`${API}/cart/items`)
      .send({ productId: p.id, quantity: 2 })
      .expect((r) => expect(r.status).toBeLessThan(300));
    const res = await agent
      .post(`${API}/orders`)
      .set("Idempotency-Key", randomUUID())
      .send({
        customer: { fullName: "রহিম উদ্দিন", phone, email: `c-${randomUUID().slice(0, 6)}@example.test` },
        shippingAddress: {
          fullName: "রহিম উদ্দিন",
          phone,
          division: "ঢাকা",
          district: "ঢাকা",
          upazila: "ধানমন্ডি",
          addressLine: "বাড়ি ১২, রোড ৫",
        },
        shippingMethodId: "standard",
        paymentMethod: "cod",
      })
      .expect(201);
    return res.body as { orderNumber: string; total: number; status: string };
  }
  const book = (orderNumber: string, body: object = { courier: "REDX", deliveryAreaId: 1, deliveryArea: "Test Area", weightGrams: 700 }) =>
    admin.post(`${API}/admin/orders/${orderNumber}/shipments`).send(body);
  const orderRow = (orderNumber: string) =>
    t.prisma.order.findUniqueOrThrow({ where: { orderNumber }, include: { payments: true, shipments: { include: { events: true } } } });
  function connect(opts: { cookie?: string; origin?: string | null } = {}): Promise<Socket> {
    const headers: Record<string, string> = {};
    if (opts.origin !== null) headers.Origin = opts.origin ?? ORIGIN;
    if (opts.cookie) headers.Cookie = opts.cookie;
    const s = io(baseUrl, {
      path: REALTIME_PATH,
      addTrailingSlash: false,
      transports: ["websocket"],
      extraHeaders: headers,
      reconnection: false,
      forceNew: true,
    });
    sockets.push(s);
    return new Promise((resolve, reject) => {
      s.once("connect", () => resolve(s));
      s.once("connect_error", (e) => reject(e));
    });
  }
  const nextEvent = <T>(s: Socket, name: string, ms = 5000) =>
    new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`no ${name} within ${ms} ms`)), ms);
      s.once(name, (v: T) => {
        clearTimeout(timer);
        resolve(v);
      });
    });
  /** Signs in with a fresh session and returns its cookie for the socket handshake. */
  const sessionCookie = async (email: string) => {
    const r = await t.http().post(`${API}/auth/login`).set("Origin", ORIGIN).send({ email, password: PASSWORD }).expect(200);
    const set = ([] as string[]).concat(r.headers["set-cookie"] ?? []);
    const c = set.find((x) => x.startsWith("kb_session="));
    if (!c) throw new Error("no session cookie");
    return c.split(";")[0];
  };

  beforeAll(async () => {
    t = await createTestApp({
      env: {
        REDX_WEBHOOK_TOKEN,
        // Real Steadfast provider with fake keys: must refuse before any network call.
        STEADFAST_API_KEY: "fake-api-key",
        STEADFAST_SECRET_KEY: "fake-secret-key",
        STEADFAST_CREATE_ENABLED: "true",
        THROTTLE_ORDER_LIMIT: "10000",
        ORDER_CONTACT_LIMIT: "10000",
        THROTTLE_CART_CREATE_LIMIT: "10000",
        THROTTLE_AUTH_LIMIT: "1000",
      },
    });
    t.app.get(CourierService).useProvider(redx);
    await t.app.listen(0, "127.0.0.1");
    baseUrl = `http://127.0.0.1:${(t.app.getHttpServer().address() as AddressInfo).port}`;
    await truncateAll(t.prisma);
    await seedReference(t.prisma);
    await t.prisma.businessSetting.upsert({
      where: { key: "orderMaxOpenPerPhone" },
      create: { key: "orderMaxOpenPerPhone", value: 50, isPublic: false },
      update: { value: 50 },
    });
    categoryId = (await t.prisma.category.create({ data: { slug: "courier-cat", name: "কুরিয়ার" } })).id;
    await makeUser("admin@example.test", "admin");
    await makeUser("support@example.test", "support");
    await makeUser("customer@example.test", "customer");
    admin = await login("admin@example.test");
    support = await login("support@example.test");
    customerAgent = await login("customer@example.test");
  });

  afterAll(async () => {
    for (const s of sockets) s.disconnect();
    await t?.close();
  });

  it("courier overview and areas need orders:read; Steadfast is never bookable outside production", async () => {
    await t.http().get(`${API}/admin/courier`).expect(401);
    const r = await admin.get(`${API}/admin/courier`).expect(200);
    const by = Object.fromEntries(r.body.couriers.map((c: { code: string }) => [c.code, c]));
    expect(by.REDX).toMatchObject({ configured: true, canCreate: true, sandbox: true });
    expect(by.STEADFAST).toMatchObject({ configured: true, canCreate: false, sandbox: false, supportsCancel: false });
    expect(r.body.webhooks).toEqual({ redx: true, steadfast: false });
    const areas = await admin.get(`${API}/admin/courier/areas`).expect(200);
    expect(areas.body[0]).toMatchObject({ id: 1, name: "Test Area" });
  });

  it("refuses Steadfast booking without making any HTTP request", async () => {
    const o = await placeOrder();
    const spy = jest.spyOn(globalThis, "fetch");
    try {
      const r = await book(o.orderNumber, { courier: "STEADFAST" }).expect(503);
      expect(r.body.code).toBe("COURIER_DISABLED");
      expect(spy.mock.calls.filter(([u]) => String(u).includes("packzy"))).toHaveLength(0);
    } finally {
      spy.mockRestore();
    }
    expect(await t.prisma.shipment.count({ where: { order: { orderNumber: o.orderNumber } } })).toBe(0);
  });

  it("books a RedX parcel: order PROCESSING, COD = order total, audited, one active parcel per order", async () => {
    const o = await placeOrder();
    expect(o.status).toBe("CONFIRMED");
    const r = await book(o.orderNumber).expect(201);
    expect(r.body).toHaveLength(1);
    expect(r.body[0]).toMatchObject({
      courier: "REDX",
      sandbox: true,
      status: "PICKUP_PENDING",
      codAmount: o.total,
      weightGrams: 700,
      isActive: true,
    });
    const sent = redx.parcels.get(r.body[0].trackingId)!.input;
    expect(sent).toMatchObject({ invoice: o.orderNumber, recipientPhone: "01712345678", codAmount: o.total, deliveryAreaId: 1 });
    const row = await orderRow(o.orderNumber);
    expect(row.status).toBe("PROCESSING");
    expect(await t.prisma.auditLog.count({ where: { action: "shipment.create", entityId: row.id } })).toBe(1);
    const again = await book(o.orderNumber).expect(409);
    expect(again.body.code).toBe("SHIPMENT_EXISTS");
    // support may read, not book
    await support.get(`${API}/admin/orders/${o.orderNumber}/shipments`).expect(200);
  });

  it("refuses booking for cancelled orders and validates input", async () => {
    const o = await placeOrder();
    await admin.post(`${API}/admin/orders/${o.orderNumber}/cancel`).send({ reason: "test" }).expect(200);
    expect((await book(o.orderNumber).expect(409)).body.code).toBe("SHIPMENT_NOT_ALLOWED");
    const o2 = await placeOrder();
    expect((await book(o2.orderNumber, { courier: "DHL" }).expect(400)).body.code).toBe("VALIDATION_FAILED");
    expect((await book(o2.orderNumber, { courier: "REDX", weightGrams: 5 }).expect(400)).body.code).toBe("VALIDATION_FAILED");
  });

  it("webhook: wrong token is refused; the payload is only a trigger (status comes from the courier API)", async () => {
    const o = await placeOrder();
    const tracking = (await book(o.orderNumber).expect(201)).body[0].trackingId as string;
    await t.http().post(`${API}/courier/webhooks/redx?token=wrong`).send({ tracking_number: tracking, status: "delivered" }).expect(401);
    await t.http().post(`${API}/courier/webhooks/redx`).send({ tracking_number: tracking, status: "delivered" }).expect(401);
    // Forged "delivered" while the courier really says out-for-delivery:
    redx.advance(tracking, "delivery-in-progress", "Parcel is out for delivery", "পার্সেল ডেলিভারির জন্য বের হয়েছে");
    await t.prisma.shipment.updateMany({ where: { trackingId: tracking }, data: { lastSyncedAt: new Date(0) } });
    await t
      .http()
      .post(`${API}/courier/webhooks/redx?token=${REDX_WEBHOOK_TOKEN}`)
      .send({ tracking_number: tracking, status: "delivered" })
      .expect(200);
    const row = await orderRow(o.orderNumber);
    expect(row.status).toBe("SHIPPED");
    expect(row.shipments[0].status).toBe("OUT_FOR_DELIVERY");
    expect(row.payments[0].status).toBe("PENDING");
    // unknown parcels are acknowledged and ignored
    await t.http().post(`${API}/courier/webhooks/redx?token=${REDX_WEBHOOK_TOKEN}`).send({ tracking_number: "NOPE" }).expect(200);
    // Steadfast webhook is off while its token is unset
    await t
      .http()
      .post(`${API}/courier/webhooks/steadfast`)
      .set("Authorization", "Bearer anything-long-enough-0123456789")
      .send({})
      .expect(401);
  });

  it("delivery moves the order to DELIVERED and records the COD cash; public tracking shows the parcel without money", async () => {
    const o = await placeOrder();
    const tracking = (await book(o.orderNumber).expect(201)).body[0].trackingId as string;
    redx.advance(tracking, "ready-for-delivery", "Package is picked up", "পার্সেল পিকাপ সম্পন্ন হয়েছে");
    redx.advance(tracking, "delivered", "Package is delivered", "পার্সেল ডেলিভারি সম্পন্ন হয়েছে");
    const refreshed = await admin.post(`${API}/admin/orders/${o.orderNumber}/shipments/refresh`).expect(200);
    expect(refreshed.body[0]).toMatchObject({ status: "DELIVERED", courierStatus: "delivered", deliveryCharge: 60 });
    const row = await orderRow(o.orderNumber);
    expect(row.status).toBe("DELIVERED");
    expect(row.payments[0].status).toBe("PAID");
    // History went CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED
    const hist = await t.prisma.orderStatusHistory.findMany({ where: { orderId: row.id }, orderBy: { createdAt: "asc" } });
    expect(hist.map((h) => h.toStatus)).toEqual(["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"]);
    // Re-reading again changes nothing and does not duplicate events
    const before = await t.prisma.shipmentEvent.count({ where: { shipment: { trackingId: tracking } } });
    await admin.post(`${API}/admin/orders/${o.orderNumber}/shipments/refresh`).expect(200);
    expect(await t.prisma.shipmentEvent.count({ where: { shipment: { trackingId: tracking } } })).toBe(before);

    const track = await t.http().post(`${API}/orders/track`).send({ orderNumber: o.orderNumber, phone: "01712345678" }).expect(200);
    expect(track.body.shipment).toMatchObject({ courier: "REDX", trackingId: tracking, status: "DELIVERED", sandbox: true });
    expect(track.body.shipment.events.map((e: { label: string }) => e.label)).toEqual(
      expect.arrayContaining(["পার্সেল পিকাপ সম্পন্ন হয়েছে", "পার্সেল ডেলিভারি সম্পন্ন হয়েছে"]),
    );
    expect(JSON.stringify(track.body.shipment)).not.toMatch(/codAmount|deliveryCharge|deliveryArea/);
  });

  it("a returned parcel never cancels or returns the order by itself", async () => {
    const o = await placeOrder();
    const tracking = (await book(o.orderNumber).expect(201)).body[0].trackingId as string;
    redx.advance(tracking, "ready-for-delivery", "picked", "পিকআপ");
    await admin.post(`${API}/admin/orders/${o.orderNumber}/shipments/refresh`).expect(200);
    redx.advance(tracking, "returned", "returned", "ফেরত");
    await admin.post(`${API}/admin/orders/${o.orderNumber}/shipments/refresh`).expect(200);
    const row = await orderRow(o.orderNumber);
    expect(row.shipments[0].status).toBe("RETURNED");
    expect(row.status).toBe("SHIPPED");
  });

  it("cancel deactivates the parcel at the courier and allows a new booking", async () => {
    const o = await placeOrder();
    const first = (await book(o.orderNumber).expect(201)).body[0].trackingId as string;
    await admin.post(`${API}/admin/orders/${o.orderNumber}/shipments/cancel`).send({ reason: "ভুল ঠিকানা" }).expect(200);
    expect(redx.cancelled).toContain(first);
    const second = await book(o.orderNumber).expect(201);
    expect(second.body).toHaveLength(2);
    expect(second.body.filter((s: { isActive: boolean }) => s.isActive)).toHaveLength(1);
    expect(second.body.find((s: { trackingId: string }) => s.trackingId === first)).toMatchObject({ isActive: false, status: "CANCELLED" });
  });

  it("a failed courier cancel closes a sandbox parcel locally, but blocks a real one", async () => {
    redx.cancelFails = true;
    try {
      const a = await placeOrder();
      await book(a.orderNumber).expect(201);
      await admin.post(`${API}/admin/orders/${a.orderNumber}/shipments/cancel`).send({ reason: "sandbox test" }).expect(200);
      expect((await orderRow(a.orderNumber)).shipments[0]).toMatchObject({ isActive: false, status: "CANCELLED" });
      redx.sandbox = false;
      const b = await placeOrder();
      await book(b.orderNumber).expect(201);
      const r = await admin.post(`${API}/admin/orders/${b.orderNumber}/shipments/cancel`).send({ reason: "real test" }).expect(502);
      expect(r.body.code).toBe("COURIER_UNAVAILABLE");
      expect((await orderRow(b.orderNumber)).shipments[0]).toMatchObject({ isActive: true });
      redx.cancelFails = false;
      await admin.post(`${API}/admin/orders/${b.orderNumber}/shipments/cancel`).send({ reason: "real test" }).expect(200);
    } finally {
      redx.cancelFails = false;
      redx.sandbox = true;
    }
  });

  it("accepts the same tracking id on different orders (RedX sandbox behaviour)", async () => {
    redx.fixedId = "20A316MOG0DI";
    try {
      const a = await placeOrder();
      const b = await placeOrder();
      await book(a.orderNumber).expect(201);
      await book(b.orderNumber).expect(201);
      expect(await t.prisma.shipment.count({ where: { trackingId: "20A316MOG0DI" } })).toBe(2);
    } finally {
      redx.fixedId = null;
      await t.prisma.shipment.updateMany({ where: { trackingId: "20A316MOG0DI" }, data: { isActive: false } });
    }
  });

  it("background sync re-reads stale active parcels only", async () => {
    const o = await placeOrder();
    const tracking = (await book(o.orderNumber).expect(201)).body[0].trackingId as string;
    redx.advance(tracking, "ready-for-delivery", "picked", "পিকআপ");
    await t.prisma.shipment.updateMany({ data: { lastSyncedAt: new Date() } });
    await t.prisma.shipment.updateMany({ where: { trackingId: tracking }, data: { lastSyncedAt: new Date(Date.now() - 3_600_000) } });
    const r = await t.app.get(CourierService).syncDue();
    expect(r).toMatchObject({ checked: 1, changed: 1, failed: 0 });
    expect((await orderRow(o.orderNumber)).status).toBe("SHIPPED");
  });

  describe("Socket.IO live updates", () => {
    it("refuses a handshake from a foreign origin", async () => {
      await expect(connect({ origin: "https://evil.example" })).rejects.toBeTruthy();
    });

    it("customer follows an order with order number + phone and gets pushed updates; wrong phone gets nothing", async () => {
      const o = await placeOrder(t.agent(), "01722222222");
      const tracking = (await book(o.orderNumber).expect(201)).body[0].trackingId as string;
      const s = await connect();
      const bad = await s.emitWithAck("track:subscribe", { orderNumber: o.orderNumber, phone: "01799999999" });
      expect(bad).toMatchObject({ ok: false, error: "NOT_FOUND" });
      const anon = await s.emitWithAck("track:subscribe", { orderNumber: o.orderNumber });
      expect(anon).toMatchObject({ ok: false, error: "INVALID" });
      const ok = await s.emitWithAck("track:subscribe", { orderNumber: o.orderNumber, phone: "01722222222" });
      expect(ok).toMatchObject({ ok: true, view: { orderNumber: o.orderNumber, shipment: { trackingId: tracking } } });
      expect(JSON.stringify(ok.view)).not.toContain("01722222222");

      const update = nextEvent<{ status: string; shipment: { status: string } }>(s, "track:update");
      redx.advance(tracking, "delivery-in-progress", "out", "ডেলিভারির জন্য বের হয়েছে");
      await admin.post(`${API}/admin/orders/${o.orderNumber}/shipments/refresh`).expect(200);
      const v = await update;
      expect(v).toMatchObject({ status: "SHIPPED", shipment: { status: "OUT_FOR_DELIVERY" } });
    });

    it("signed-in owner follows their order without the phone; another customer cannot", async () => {
      const o = await placeOrder(customerAgent, "01733333333");
      const own = await connect({ cookie: await sessionCookie("customer@example.test") });
      expect(await own.emitWithAck("track:subscribe", { orderNumber: o.orderNumber })).toMatchObject({ ok: true });
      await makeUser("other@example.test", "customer");
      const other = await connect({ cookie: await sessionCookie("other@example.test") });
      expect(await other.emitWithAck("track:subscribe", { orderNumber: o.orderNumber })).toMatchObject({ ok: false, error: "NOT_FOUND" });
    });

    it("staff sockets get a nudge for every order; customers do not", async () => {
      const staff = await connect({ cookie: await sessionCookie("admin@example.test") });
      const cust = await connect({ cookie: await sessionCookie("customer@example.test") });
      let customerGotIt = false;
      cust.on("shipment:update", () => (customerGotIt = true));
      const o = await placeOrder();
      const nudge = nextEvent<{ orderNumber: string }>(staff, "shipment:update");
      await book(o.orderNumber).expect(201);
      expect(await nudge).toEqual({ orderNumber: o.orderNumber });
      await new Promise((r) => setTimeout(r, 200));
      expect(customerGotIt).toBe(false);
    });
  });
});
