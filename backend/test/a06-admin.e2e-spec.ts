/**
 * Agent 06 e2e: admin-dashboard, settings, content, communication, audit-log viewer.
 * Run: DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a06 npx jest --config test/jest-e2e.config.cjs --runInBand test/a06-admin.e2e-spec.ts
 */
import { hash } from "@node-rs/argon2";
import type TestAgent from "supertest/lib/agent";
import { seedReference } from "../prisma/seed";
import { AuthModule } from "../src/modules/auth/auth.module";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const PASSWORD = "Test-pass-1234";
const API = "/api/v1";

describe("A06 admin modules (e2e)", () => {
  let t: TestApp;
  let admin: TestAgent;
  let support: TestAgent;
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
    // AuthModule is imported explicitly so the default-deny guard is active even before it is listed in app.module.ts.
    t = await createTestApp({ imports: [AuthModule] });
    await truncateAll(t.prisma);
    await seedReference(t.prisma);
    await makeUser("admin@example.test", "admin");
    await makeUser("support@example.test", "support");
    await makeUser("customer@example.test", "customer");
    admin = await login("admin@example.test");
    support = await login("support@example.test");
    customer = await login("customer@example.test");
  });

  afterAll(async () => {
    await t?.close();
  });

  describe("permissions", () => {
    it("rejects anonymous access to admin routes with 401", async () => {
      await t.http().get(`${API}/admin/dashboard/overview`).expect(401);
      await t.http().get(`${API}/admin/settings`).expect(401);
    });

    it("rejects a customer with 403", async () => {
      const res = await customer.get(`${API}/admin/dashboard/overview`).expect(403);
      expect(res.body.code).toBe("FORBIDDEN");
    });

    it("lets support read the dashboard and inbox but not settings, content or audit", async () => {
      await support.get(`${API}/admin/dashboard/overview`).expect(200);
      await support.get(`${API}/admin/contact-submissions`).expect(200);
      await support.get(`${API}/admin/settings`).expect(403);
      await support.put(`${API}/admin/settings`).send({ storeName: "X" }).expect(403);
      await support.post(`${API}/admin/content/pages`).send({ slug: "x", title: "x", body: "x" }).expect(403);
      await support.get(`${API}/admin/audit-logs`).expect(403);
    });
  });

  describe("dashboard", () => {
    it("returns zeros for an empty store (no fake numbers)", async () => {
      const res = await admin.get(`${API}/admin/dashboard/overview`).expect(200);
      expect(res.body.orders).toEqual({ total: 0, today: 0, open: 0, pendingPayment: 0 });
      expect(res.body.revenue.allTime).toEqual({ gross: 0, refunded: 0, net: 0, orders: 0 });
      expect(res.body.products).toEqual({ total: 0, active: 0, lowStock: 0 });
      expect(res.body.customers.total).toBe(1);
      expect(res.body.recentOrders).toEqual([]);
    });

    it("computes revenue from real orders using the documented definition", async () => {
      const base = {
        customerName: "Test",
        customerEmail: "buyer@example.test",
        customerPhone: "01700000009",
        shippingMethodCode: "standard",
        shippingMethodName: "Standard",
        subtotal: "1000",
      };
      await t.prisma.order.createMany({
        data: [
          { ...base, orderNumber: "KB-T-1", status: "CONFIRMED", paymentStatus: "PAID", paymentProvider: "SANDBOX", grandTotal: "1000.50" },
          { ...base, orderNumber: "KB-T-2", status: "DELIVERED", paymentStatus: "PENDING", paymentProvider: "COD", grandTotal: "500" },
          { ...base, orderNumber: "KB-T-3", status: "CONFIRMED", paymentStatus: "PENDING", paymentProvider: "COD", grandTotal: "700" },
          { ...base, orderNumber: "KB-T-4", status: "CANCELLED", paymentStatus: "PAID", paymentProvider: "SANDBOX", grandTotal: "900" },
          {
            ...base,
            orderNumber: "KB-T-5",
            status: "PROCESSING",
            paymentStatus: "PARTIALLY_REFUNDED",
            paymentProvider: "SANDBOX",
            grandTotal: "300",
          },
        ],
      });
      const o5 = await t.prisma.order.findUniqueOrThrow({ where: { orderNumber: "KB-T-5" } });
      await t.prisma.refund.create({ data: { orderId: o5.id, amount: "100", reason: "test", status: "SUCCEEDED" } });
      await t.prisma.refund.create({ data: { orderId: o5.id, amount: "50", reason: "pending", status: "PENDING" } });

      const res = await admin.get(`${API}/admin/dashboard/overview`).expect(200);
      expect(res.body.orders.total).toBe(5);
      expect(res.body.orders.open).toBe(3); // KB-T-1, 3, 5
      expect(res.body.revenue.allTime).toEqual({ gross: 1800.5, refunded: 100, net: 1700.5, orders: 3 });
      expect(res.body.recentOrders).toHaveLength(5);

      const trend = await admin.get(`${API}/admin/dashboard/sales-trend?days=7`).expect(200);
      expect(trend.body.points).toHaveLength(7);
      expect(trend.body.totals).toEqual({ orders: 5, revenue: 1700.5 });
      await admin.get(`${API}/admin/dashboard/sales-trend?days=5`).expect(400);
    });

    it("lists low-stock products and variants against each product's threshold", async () => {
      const cat = await t.prisma.category.create({ data: { slug: "a06-cat", name: "ক্যাটাগরি" } });
      const mk = (slug: string, stock: number, status: "ACTIVE" | "ARCHIVED" = "ACTIVE") =>
        t.prisma.product.create({
          data: { slug, name: slug, description: "d", categoryId: cat.id, price: "10", stock, lowStockThreshold: 5, status },
        });
      await mk("low-simple", 2);
      await mk("ok-simple", 50);
      await mk("archived-low", 0, "ARCHIVED");
      const withVariants = await mk("with-variants", 0);
      await t.prisma.productVariant.createMany({
        data: [
          { productId: withVariants.id, sku: "A06-V1", price: "10", stock: 1, label: "লাল" },
          { productId: withVariants.id, sku: "A06-V2", price: "10", stock: 40, label: "নীল" },
        ],
      });
      const res = await admin.get(`${API}/admin/dashboard/low-stock`).expect(200);
      expect(res.body.total).toBe(2);
      expect(res.body.items.map((i: { slug: string; variantLabel: string | null }) => `${i.slug}:${i.variantLabel ?? ""}`).sort()).toEqual([
        "low-simple:",
        "with-variants:লাল",
      ]);
    });

    it("ranks top products by units sold, excluding unpaid-pending, cancelled and returned orders", async () => {
      const low = await t.prisma.product.findUniqueOrThrow({ where: { slug: "low-simple" } });
      const ok = await t.prisma.product.findUniqueOrThrow({ where: { slug: "ok-simple" } });
      const base = {
        customerName: "T",
        customerEmail: "b@example.test",
        customerPhone: "01700000010",
        shippingMethodCode: "standard",
        shippingMethodName: "Standard",
        subtotal: "100",
        grandTotal: "100",
        paymentProvider: "COD" as const,
      };
      const line = (productId: string, slug: string, quantity: number) => ({
        productId,
        productName: slug,
        productSlug: slug,
        unitPrice: "10",
        quantity,
        lineTotal: String(10 * quantity),
      });
      const mkOrder = (orderNumber: string, status: "CONFIRMED" | "PENDING_PAYMENT" | "CANCELLED", items: ReturnType<typeof line>[]) =>
        t.prisma.order.create({ data: { ...base, orderNumber, status, paymentStatus: "PENDING", items: { create: items } } });
      await mkOrder("KB-T-TP1", "CONFIRMED", [line(low.id, "low-simple", 3), line(ok.id, "ok-simple", 1)]);
      await mkOrder("KB-T-TP2", "CONFIRMED", [line(ok.id, "ok-simple", 1)]);
      await mkOrder("KB-T-TP3", "PENDING_PAYMENT", [line(ok.id, "ok-simple", 50)]);
      await mkOrder("KB-T-TP4", "CANCELLED", [line(ok.id, "ok-simple", 50)]);

      const res = await admin.get(`${API}/admin/dashboard/top-products`).expect(200);
      expect(res.body.days).toBe(30);
      expect(
        res.body.items.map((i: { slug: string; unitsSold: number; orders: number; revenue: number }) => [
          i.slug,
          i.unitsSold,
          i.orders,
          i.revenue,
        ]),
      ).toEqual([
        ["low-simple", 3, 1, 30],
        ["ok-simple", 2, 2, 20],
      ]);
      const one = await admin.get(`${API}/admin/dashboard/top-products?days=7&limit=1`).expect(200);
      expect(one.body.items).toHaveLength(1);
      await admin.get(`${API}/admin/dashboard/top-products?days=3`).expect(400);
      await support.get(`${API}/admin/dashboard/top-products`).expect(200);

      const ins = await admin.get(`${API}/admin/dashboard/insights?days=7`).expect(200);
      expect(ins.body.days).toBe(7);
      const mix = Object.fromEntries(ins.body.statusMix.map((m: { status: string; orders: number }) => [m.status, m.orders]));
      // Earlier tests in this suite also placed orders, so check the orders made here are counted.
      expect(mix.CONFIRMED).toBeGreaterThanOrEqual(2);
      expect(mix.PENDING_PAYMENT).toBeGreaterThanOrEqual(1);
      expect(mix.CANCELLED).toBeGreaterThanOrEqual(1);
      expect(ins.body.paymentMethods.find((p: { provider: string }) => p.provider === "COD").orders).toBeGreaterThanOrEqual(3);
      expect(ins.body.categories.reduce((n: number, c: { units: number }) => n + c.units, 0)).toBeGreaterThanOrEqual(5);
      expect(ins.body.kpis.orders).toMatchObject({ previous: 0, change: null });
      await admin.get(`${API}/admin/dashboard/insights?days=5`).expect(400);
      await customer.get(`${API}/admin/dashboard/insights`).expect(403);
    });
  });

  describe("settings", () => {
    it("starts empty, validates, updates, audits and exposes only the public subset", async () => {
      const before = await admin.get(`${API}/admin/settings`).expect(200);
      expect(before.body.settings.storeName).toBe("");

      const bad = await admin.put(`${API}/admin/settings`).send({ contactEmail: "nope", socialFacebook: "ftp://x" }).expect(400);
      expect(bad.body.code).toBe("VALIDATION_FAILED");
      expect(Object.keys(bad.body.fieldErrors)).toEqual(expect.arrayContaining(["contactEmail", "socialFacebook"]));
      await admin.put(`${API}/admin/settings`).send({ unknownKey: "x" }).expect(400);

      const ok = await admin.put(`${API}/admin/settings`).send({ storeName: "পরীক্ষা স্টোর", contactEmail: "help@example.test" }).expect(200);
      expect(ok.body.settings.storeName).toBe("পরীক্ষা স্টোর");

      const site = await t.http().get(`${API}/content/site`).expect(200);
      expect(site.body.storeName).toBe("পরীক্ষা স্টোর");
      expect(site.body.contact.email).toBe("help@example.test");
      expect(site.body.contact.phone).toBeNull();

      const logs = await admin.get(`${API}/admin/audit-logs?action=settings.update`).expect(200);
      expect(logs.body.total).toBe(1);
      expect(logs.body.items[0].actor.email).toBe("admin@example.test");
    });

    it("v2: defaults, typed validation, merged day ranges and the public shape of /content/site", async () => {
      const before = await admin.get(`${API}/admin/settings`).expect(200);
      expect(before.body.settings).toEqual(
        expect.objectContaining({
          freeDeliveryThreshold: 1500,
          welcomeOfferEnabled: true,
          welcomeOfferCouponCode: "WELCOME10",
          festivalTheme: "none",
          highValueOrderThreshold: 10000,
          lowStockThreshold: 5,
        }),
      );

      const bad = await admin
        .put(`${API}/admin/settings`)
        .send({ chatMessengerUrl: "http://m.me/x", chatWhatsappNumber: "01712345678", festivalTheme: "halloween", lowStockThreshold: "7" })
        .expect(400);
      expect(Object.keys(bad.body.fieldErrors)).toEqual(
        expect.arrayContaining(["chatMessengerUrl", "chatWhatsappNumber", "festivalTheme", "lowStockThreshold"]),
      );
      const range = await admin.put(`${API}/admin/settings`).send({ deliveryOutsideDhakaMaxDays: 2 }).expect(400);
      expect(range.body.fieldErrors.deliveryOutsideDhakaMaxDays).toBeTruthy();

      await admin
        .put(`${API}/admin/settings`)
        .send({
          chatMessengerUrl: "https://m.me/kroybela",
          chatWhatsappNumber: "+880 1712-345678",
          festivalTheme: "eid",
          freeDeliveryThreshold: null,
          deliveryOutsideDhakaMinDays: 2,
          deliveryOutsideDhakaMaxDays: 4,
          lowStockThreshold: 7,
          highValueOrderThreshold: 20000,
        })
        .expect(200);
      // A04 reads lowStockThreshold as a JSON number.
      const row = await t.prisma.businessSetting.findUniqueOrThrow({ where: { key: "lowStockThreshold" } });
      expect(row.value).toBe(7);

      const site = await t.http().get(`${API}/content/site`).expect(200);
      expect(site.body.freeDeliveryThreshold).toBeNull();
      expect(site.body.welcomeOffer).toEqual(expect.objectContaining({ enabled: true, couponCode: "WELCOME10" }));
      expect(site.body.chat).toEqual({ messengerUrl: "https://m.me/kroybela", whatsappNumber: "8801712345678", phone: null });
      expect(site.body.deliveryEstimates).toEqual({ insideDhaka: { minDays: 1, maxDays: 2 }, outsideDhaka: { minDays: 2, maxDays: 4 } });
      expect(site.body.festivalTheme).toBe("eid");
      expect(JSON.stringify(site.body)).not.toMatch(/highValue|lowStock/);
    });
  });

  describe("content", () => {
    it("pages: create draft (hidden), publish (visible), duplicate slug 409, delete", async () => {
      const created = await admin
        .post(`${API}/admin/content/pages`)
        .send({ slug: "return-policy", title: "রিটার্ন নীতি", body: "লেখা" })
        .expect(201);
      await t.http().get(`${API}/content/pages/return-policy`).expect(404);
      await admin.patch(`${API}/admin/content/pages/${created.body.id}`).send({ status: "PUBLISHED" }).expect(200);
      const pub = await t.http().get(`${API}/content/pages/return-policy`).expect(200);
      expect(pub.body.title).toBe("রিটার্ন নীতি");
      expect(pub.body.publishedAt).toBeTruthy();
      const dup = await admin.post(`${API}/admin/content/pages`).send({ slug: "return-policy", title: "x", body: "x" }).expect(409);
      expect(dup.body.fieldErrors.slug).toBeTruthy();
      const list = await admin.get(`${API}/admin/content/pages?status=PUBLISHED`).expect(200);
      expect(list.body.total).toBe(1);
      await admin.delete(`${API}/admin/content/pages/${created.body.id}`).expect(204);
      await t.http().get(`${API}/content/pages/return-policy`).expect(404);
    });

    it("hero banners and home sections feed GET /content/home", async () => {
      const b1 = await admin
        .post(`${API}/admin/content/banners`)
        .send({ title: "শীতের অফার", imageUrl: "/media/2026/12/a.webp", altText: "শীতের অফার", linkUrl: "/category/x" })
        .expect(201);
      await admin
        .post(`${API}/admin/content/banners`)
        .send({ title: "ভবিষ্যৎ", imageUrl: "/media/2026/12/b.webp", altText: "b", startsAt: "2099-01-01T00:00:00Z" })
        .expect(201);
      await admin.post(`${API}/admin/content/banners`).send({ title: "x", imageUrl: "javascript:alert(1)", altText: "x" }).expect(400);
      await admin
        .post(`${API}/admin/content/banners`)
        .send({ title: "x", imageUrl: "/media/x.webp", altText: "x", startsAt: "2026-12-10T00:00:00Z", endsAt: "2026-12-01T00:00:00Z" })
        .expect(400);

      await admin
        .post(`${API}/admin/content/home-sections`)
        .send({ key: "new-arrivals", title: "নতুন পণ্য", type: "PRODUCT_LIST", config: { source: "new", limit: 8 } })
        .expect(201);
      await admin
        .post(`${API}/admin/content/home-sections`)
        .send({ key: "bad", title: "x", type: "PRODUCT_LIST", config: { source: "nope" } })
        .expect(400);
      await admin
        .post(`${API}/admin/content/home-sections`)
        .send({ key: "new-arrivals", title: "dup", type: "RICH_TEXT", config: { body: "x" } })
        .expect(409);

      const home = await t.http().get(`${API}/content/home`).expect(200);
      expect(home.body.heroBanners).toHaveLength(1);
      expect(home.body.heroBanners[0]).toMatchObject({ id: b1.body.id, imageUrl: "/media/2026/12/a.webp", linkUrl: "/category/x" });
      expect(home.body.sections).toEqual([
        expect.objectContaining({ key: "new-arrivals", type: "PRODUCT_LIST", config: { source: "new", limit: 8 } }),
      ]);

      const banners = await admin.get(`${API}/admin/content/banners`).expect(200);
      const reversed = banners.body.map((b: { id: string }) => b.id).reverse();
      const reordered = await admin.put(`${API}/admin/content/banners/order`).send({ ids: reversed }).expect(200);
      expect(reordered.body.map((b: { id: string }) => b.id)).toEqual(reversed);

      await admin.patch(`${API}/admin/content/banners/${b1.body.id}`).send({ active: false }).expect(200);
      const home2 = await t.http().get(`${API}/content/home`).expect(200);
      expect(home2.body.heroBanners).toHaveLength(0);
    });

    it("builder: default layout is idempotent, built-ins and promo banners carry English text", async () => {
      const first = await admin.post(`${API}/admin/content/home-sections/defaults`).expect(201);
      const blocks = first.body
        .filter((s: { type: string }) => s.type === "BUILTIN")
        .map((s: { config: { block: string } }) => s.config.block);
      expect(blocks).toEqual(expect.arrayContaining(["hero", "trust", "categories", "newsletter"]));
      const again = await admin.post(`${API}/admin/content/home-sections/defaults`).expect(201);
      expect(again.body).toHaveLength(first.body.length);
      await support.post(`${API}/admin/content/home-sections/defaults`).expect(403);

      const trust = first.body.find((s: { config: { block?: string } }) => s.config.block === "trust");
      await admin
        .patch(`${API}/admin/content/home-sections/${trust.id}`)
        .send({ config: { block: "trust", items: [{ icon: "truck", title: "দ্রুত ডেলিভারি", titleEn: "Fast delivery" }] } })
        .expect(200);
      const promo = await admin
        .post(`${API}/admin/content/home-sections`)
        .send({
          key: "winter-promo",
          title: "শীতের অফার",
          titleEn: "Winter offer",
          type: "PROMO_BANNER",
          config: { imageUrl: "/media/2026/12/p.webp", linkUrl: "/sale", heading: "শীতের অফার", headingEn: "Winter offer", theme: "light" },
        })
        .expect(201);
      expect(promo.body).toMatchObject({ titleEn: "Winter offer", config: { theme: "light", align: "left" } });

      const home = await t.http().get(`${API}/content/home`).expect(200);
      const publicTrust = home.body.sections.find((s: { config: { block?: string } }) => s.config.block === "trust");
      expect(publicTrust.config.items[0]).toMatchObject({ icon: "truck", titleEn: "Fast delivery" });
      expect(home.body.sections.find((s: { key: string }) => s.key === "winter-promo")).toMatchObject({
        titleEn: "Winter offer",
        type: "PROMO_BANNER",
      });
    });
  });

  describe("communication", () => {
    it("contact: validates, stores, drops honeypot, and runs the status workflow", async () => {
      const bad = await t.agent().post(`${API}/contact`).send({ name: "", email: "x", subject: "", message: "short" }).expect(400);
      expect(Object.keys(bad.body.fieldErrors)).toEqual(expect.arrayContaining(["name", "email", "subject", "message"]));

      await t
        .agent()
        .post(`${API}/contact`)
        .send({ name: "রহিম", email: "rahim@example.test", phone: "01712345678", subject: "অর্ডার", message: "আমার অর্ডার কবে আসবে?" })
        .expect(202);
      await t
        .agent()
        .post(`${API}/contact`)
        .send({ name: "bot", email: "bot@example.test", subject: "spam", message: "buy cheap things now", website: "http://spam" })
        .expect(202);
      expect(await t.prisma.contactSubmission.count()).toBe(1);

      const list = await support.get(`${API}/admin/contact-submissions?status=NEW`).expect(200);
      expect(list.body.total).toBe(1);
      const id = list.body.items[0].id;
      await support
        .patch(`${API}/admin/contact-submissions/${id}`)
        .send({ status: "IN_PROGRESS", internalNote: "কল করা হয়েছে" })
        .expect(200);
      const resolved = await support.patch(`${API}/admin/contact-submissions/${id}`).send({ status: "RESOLVED" }).expect(200);
      expect(resolved.body.resolvedAt).toBeTruthy();
      const conflict = await support.patch(`${API}/admin/contact-submissions/${id}`).send({ status: "NEW" }).expect(409);
      expect(conflict.body.fieldErrors.status).toBeTruthy();
    });

    it("newsletter: double opt-in through the outbox, confirm, unsubscribe, CSV export", async () => {
      await t.agent().post(`${API}/newsletter`).send({ email: "Reader@Example.test", source: "footer" }).expect(202);
      const sub = await t.prisma.newsletterSubscriber.findUniqueOrThrow({ where: { email: "reader@example.test" } });
      expect(sub.status).toBe("PENDING");
      const mail = await t.prisma.emailOutbox.findFirstOrThrow({ where: { to: "reader@example.test", template: "newsletter-confirm" } });
      expect(mail.status).toBe("CAPTURED");
      const url = (mail.data as { confirmUrl: string }).confirmUrl;
      const token = new URL(url).searchParams.get("token") ?? "";

      await t.http().get(`${API}/newsletter/confirm?token=wrong-token-wrong-token-wrong`).expect(400);
      const confirmed = await t
        .http()
        .get(`${API}/newsletter/confirm?token=${encodeURIComponent(token)}`)
        .expect(200);
      expect(confirmed.body).toMatchObject({ status: "CONFIRMED", email: "re***@example.test" });
      await t
        .http()
        .get(`${API}/newsletter/confirm?token=${encodeURIComponent(token)}`)
        .expect(400); // single use

      // A repeat signup of a confirmed address sends nothing new.
      await t.agent().post(`${API}/newsletter`).send({ email: "reader@example.test" }).expect(202);
      expect(await t.prisma.emailOutbox.count({ where: { to: "reader@example.test" } })).toBe(1);

      const csv = await support.get(`${API}/admin/newsletter-subscribers/export`).expect(200);
      expect(csv.headers["content-type"]).toContain("text/csv");
      expect(csv.text).toContain("reader@example.test");

      await t.agent().post(`${API}/newsletter/unsubscribe`).send({ token: confirmed.body.unsubscribeToken }).expect(200);
      const after = await t.prisma.newsletterSubscriber.findUniqueOrThrow({ where: { email: "reader@example.test" } });
      expect(after.status).toBe("UNSUBSCRIBED");
      const csv2 = await support.get(`${API}/admin/newsletter-subscribers/export`).expect(200);
      expect(csv2.text).not.toContain("reader@example.test");

      const exportLogs = await admin.get(`${API}/admin/audit-logs?action=newsletter.export`).expect(200);
      expect(exportLogs.body.total).toBe(2);
    });

    it("rate-limits the public forms (5 per 10 minutes per IP)", async () => {
      // The previous test already made 2 newsletter requests from this IP, so 3 more are allowed.
      const results: { status: number; retryAfter?: string; code?: string }[] = [];
      for (let i = 0; i < 5; i++) {
        const res = await t
          .agent()
          .post(`${API}/newsletter`)
          .send({ email: `rl${i}@example.test` });
        results.push({ status: res.status, retryAfter: res.headers["retry-after"], code: res.body?.code });
      }
      expect(results.map((r) => r.status)).toEqual([202, 202, 202, 429, 429]);
      expect(results[3].code).toBe("RATE_LIMITED");
      expect(Number(results[3].retryAfter)).toBeGreaterThan(0);
    });
  });
});
