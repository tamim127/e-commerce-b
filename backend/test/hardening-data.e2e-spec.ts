/**
 * Backend hardening round: data retention, tokens at rest, cart/coupon limits, load shedding, admin image host policy.
 * Run: DATABASE_URL=...kb_test_f1_main npx jest --config test/jest-e2e.config.cjs --runInBand test/hardening-data.e2e-spec.ts
 */
import { randomUUID } from "node:crypto";
import { hashToken } from "../src/modules/auth/crypto.util";
import { RetentionService } from "../src/modules/jobs/retention.service";
import { MAIL_TRANSPORT } from "../src/modules/mail/mail.transport";
import { createAdmin } from "../src/modules/users/cli/create-admin";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const API = "/api/v1";
const ADMIN_PASSWORD = "Kroy-Bela#2026x";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
let seq = 0;
const ago = (ms: number) => new Date(Date.now() - ms);
const email = (p = "u") => `${p}${++seq}-${randomUUID().slice(0, 6)}@example.test`;

describe("retention purge jobs", () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
    await truncateAll(t.prisma);
  });
  afterAll(() => t?.close());

  it("removes expired sessions/tokens, old idempotency keys, abandoned GUEST carts and old outbox rows; keeps everything live", async () => {
    const u = await t.prisma.user.create({ data: { email: email("ret"), fullName: "R", passwordHash: "x" } });
    const sess = (over: object) =>
      t.prisma.session.create({
        data: { userId: u.id, tokenHash: hashToken(randomUUID()), expiresAt: ago(-DAY), absoluteExpiresAt: ago(-DAY), ...over },
      });
    const sOld = await sess({ expiresAt: ago(10 * DAY), absoluteExpiresAt: ago(10 * DAY) }); // expired 10 d ago
    const sRevoked = await sess({ revokedAt: ago(9 * DAY) });
    const sLive = await sess({});
    const sRecentlyExpired = await sess({ expiresAt: ago(DAY), absoluteExpiresAt: ago(DAY) }); // inside the 7 d grace

    const tok = (over: object) => ({ userId: u.id, tokenHash: hashToken(randomUUID()), expiresAt: ago(-DAY), ...over });
    const vOld = await t.prisma.emailVerificationToken.create({ data: tok({ expiresAt: ago(8 * DAY) }) });
    const vUsed = await t.prisma.emailVerificationToken.create({ data: tok({ usedAt: ago(8 * DAY) }) });
    const vLive = await t.prisma.emailVerificationToken.create({ data: tok({}) });
    const rOld = await t.prisma.passwordResetToken.create({ data: tok({ expiresAt: ago(8 * DAY) }) });
    const rLive = await t.prisma.passwordResetToken.create({ data: tok({}) });

    const idem = (key: string, createdAt: Date) =>
      t.prisma.idempotencyKey.create({
        data: { key, scope: "POST /orders", requestHash: "h", status: "COMPLETED", expiresAt: ago(-DAY), createdAt },
      });
    const iOld = await idem("old-key-0001", ago(3 * DAY));
    const iNew = await idem("new-key-0001", ago(HOUR));

    const gOld = await t.prisma.cart.create({ data: { guestTokenHash: hashToken(randomUUID()), updatedAt: ago(40 * DAY) } });
    await t.prisma.$executeRaw`UPDATE carts SET updated_at = ${ago(40 * DAY)} WHERE id = ${gOld.id}::uuid`;
    const gNew = await t.prisma.cart.create({ data: { guestTokenHash: hashToken(randomUUID()) } });
    const uCart = await t.prisma.cart.create({ data: { userId: u.id } });
    await t.prisma.$executeRaw`UPDATE carts SET updated_at = ${ago(400 * DAY)} WHERE id = ${uCart.id}::uuid`; // a customer's own cart is never purged

    const mail = (createdAt: Date, template = "order-confirmation") =>
      t.prisma.emailOutbox.create({
        data: { to: "x@example.test", template, subject: "s", bodyText: "plain", status: "CAPTURED", createdAt },
      });
    const mOld = await mail(ago(31 * DAY));
    const mNew = await mail(ago(DAY));
    const resetLink = "https://shop.example/reset-password?token=SECRET-TOKEN-VALUE";
    const tokenMailFresh = await t.prisma.emailOutbox.create({
      data: {
        to: "x@example.test",
        template: "password-reset",
        subject: "s",
        bodyText: resetLink,
        bodyHtml: `<a href="${resetLink}">x</a>`,
        data: { fullName: "R", resetUrl: resetLink },
        status: "CAPTURED",
        createdAt: ago(HOUR),
      },
    });
    const tokenMailStale = await t.prisma.emailOutbox.create({
      data: {
        to: "x@example.test",
        template: "password-reset",
        subject: "s",
        bodyText: resetLink,
        bodyHtml: `<a href="${resetLink}">x</a>`,
        data: { fullName: "R", resetUrl: resetLink },
        status: "CAPTURED",
        createdAt: ago(3 * DAY),
      },
    });

    const result = await t.app.get(RetentionService).run();
    expect(result).toEqual({
      sessions: 2,
      verificationTokens: 2,
      resetTokens: 1,
      idempotencyKeys: 1,
      guestCarts: 1,
      emailOutbox: 1,
      tokenMailsScrubbed: 1,
    });

    const exists = {
      sessions: async (id: string) => !!(await t.prisma.session.findUnique({ where: { id } })),
      v: async (id: string) => !!(await t.prisma.emailVerificationToken.findUnique({ where: { id } })),
      r: async (id: string) => !!(await t.prisma.passwordResetToken.findUnique({ where: { id } })),
      i: async (id: string) => !!(await t.prisma.idempotencyKey.findUnique({ where: { id } })),
      c: async (id: string) => !!(await t.prisma.cart.findUnique({ where: { id } })),
      m: async (id: string) => !!(await t.prisma.emailOutbox.findUnique({ where: { id } })),
    };
    expect([await exists.sessions(sOld.id), await exists.sessions(sRevoked.id)]).toEqual([false, false]);
    expect([await exists.sessions(sLive.id), await exists.sessions(sRecentlyExpired.id)]).toEqual([true, true]);
    expect([await exists.v(vOld.id), await exists.v(vUsed.id), await exists.v(vLive.id)]).toEqual([false, false, true]);
    expect([await exists.r(rOld.id), await exists.r(rLive.id)]).toEqual([false, true]);
    expect([await exists.i(iOld.id), await exists.i(iNew.id)]).toEqual([false, true]);
    expect([await exists.c(gOld.id), await exists.c(gNew.id), await exists.c(uCart.id)]).toEqual([false, true, true]);
    expect([await exists.m(mOld.id), await exists.m(mNew.id)]).toEqual([false, true]);

    // token mails: the fresh one keeps its link (outbox delivery needs it), the stale one lost it
    const fresh = await t.prisma.emailOutbox.findUniqueOrThrow({ where: { id: tokenMailFresh.id } });
    expect(fresh.bodyText).toContain("SECRET-TOKEN-VALUE");
    const stale = await t.prisma.emailOutbox.findUniqueOrThrow({ where: { id: tokenMailStale.id } });
    expect(JSON.stringify(stale)).not.toContain("SECRET-TOKEN-VALUE");
    expect(stale.bodyHtml).toBeNull();
    expect(stale.data).toMatchObject({ fullName: "R", redacted: true });

    // idempotent: a second run has nothing left to do
    expect(await t.app.get(RetentionService).run()).toEqual({
      sessions: 0,
      verificationTokens: 0,
      resetTokens: 0,
      idempotencyKeys: 0,
      guestCarts: 0,
      emailOutbox: 0,
      tokenMailsScrubbed: 0,
    });
  });

  it("retention windows are configuration (RETENTION_* env), validated", async () => {
    const { buildAppConfig } = await import("../src/config/app.config");
    const c = buildAppConfig({
      DATABASE_URL: process.env.DATABASE_URL,
      RETENTION_EMAIL_OUTBOX_DAYS: "90",
      RETENTION_GUEST_CARTS_DAYS: "7",
    });
    expect(c.retention).toMatchObject({
      emailOutboxDays: 90,
      guestCartsDays: 7,
      expiredTokensDays: 7,
      idempotencyHours: 48,
      tokenMailHours: 48,
    });
    expect(() => buildAppConfig({ DATABASE_URL: process.env.DATABASE_URL, RETENTION_IDEMPOTENCY_HOURS: "0" })).toThrow(
      /RETENTION_IDEMPOTENCY_HOURS/,
    );
  });
});

describe("tokens at rest", () => {
  it("reset and verification tokens are stored only as SHA-256 hashes; a really delivered token mail keeps no link", async () => {
    const delivered: Array<{ to: string; text: string }> = [];
    const t = await createTestApp({
      env: { THROTTLE_GLOBAL_LIMIT: "100000", THROTTLE_AUTH_LIMIT: "1000" },
      override: (b) =>
        b.overrideProvider(MAIL_TRANSPORT).useValue({
          name: "outbox",
          deliver: async (m: { to: string; text: string }) => {
            delivered.push({ to: m.to, text: m.text });
            return true; // pretend it really left the system
          },
        }),
    });
    try {
      await truncateAll(t.prisma);
      const e = email("tok");
      await t
        .agent()
        .post(`${API}/auth/register`)
        .send({ fullName: "গ্রাহক", email: e, phone: "01712345678", password: "abc12345" })
        .expect(201);
      const mailText = delivered.find((d) => d.to === e)!.text;
      const token = /token=([A-Za-z0-9_-]+)/.exec(mailText)![1];
      const row = await t.prisma.emailVerificationToken.findFirstOrThrow({ where: { user: { email: e } } });
      expect(row.tokenHash).toBe(hashToken(token));
      expect(row.tokenHash).not.toBe(token);
      const outbox = await t.prisma.emailOutbox.findFirstOrThrow({ where: { to: e, template: "verify-email" } });
      expect(outbox.status).toBe("SENT");
      expect(JSON.stringify(outbox)).not.toContain(token);
      expect(outbox.bodyHtml).toBeNull();
      // the token still works (it was in the mail that was delivered)
      await t.agent().post(`${API}/auth/verify-email`).send({ token }).expect(200);

      await t.agent().post(`${API}/auth/password-reset`).send({ email: e }).expect(202);
      const resetToken = /token=([A-Za-z0-9_-]+)/.exec(delivered.filter((d) => d.to === e).at(-1)!.text)![1];
      expect((await t.prisma.passwordResetToken.findFirstOrThrow({ where: { user: { email: e } } })).tokenHash).toBe(hashToken(resetToken));
      expect(JSON.stringify(await t.prisma.emailOutbox.findMany({ where: { template: "password-reset" } }))).not.toContain(resetToken);
    } finally {
      await t.close();
    }
  });
});

describe("cart, coupon and add-to-cart limits", () => {
  let t: TestApp;
  let productId: string;
  beforeAll(async () => {
    t = await createTestApp({
      env: {
        THROTTLE_GLOBAL_LIMIT: "100000",
        THROTTLE_CART_CREATE_LIMIT: "3",
        THROTTLE_CART_ADD_LIMIT: "8",
        THROTTLE_COUPON_LIMIT: "2",
        TRUST_PROXY: "1",
      },
    });
    await truncateAll(t.prisma);
    const cat = await t.prisma.category.create({ data: { slug: "cat-lim", name: "টেস্ট" } });
    productId = (
      await t.prisma.product.create({
        data: {
          slug: "p-lim",
          name: "পণ্য",
          description: "বিবরণ",
          categoryId: cat.id,
          price: "100.00",
          stock: 50,
          status: "ACTIVE",
          publishedAt: new Date(),
        },
      })
    ).id;
  });
  afterAll(() => t?.close());
  const add = (ip: string, cookie?: string) => {
    const r = t.http().post(`${API}/cart/items`).set("X-Forwarded-For", ip).send({ productId, quantity: 1 });
    return cookie ? r.set("Cookie", cookie) : r;
  };

  it("cookie-less add-to-cart creates a cart row per call: capped per IP, and the cap is on rows, not requests", async () => {
    const ip = "198.51.100.50";
    const cookies: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await add(ip).expect(200);
      cookies.push(String(r.headers["set-cookie"]).split(";")[0]);
    }
    const refused = await add(ip).expect(429);
    expect(refused.body.code).toBe("RATE_LIMITED");
    expect(Number(refused.headers["retry-after"])).toBeGreaterThan(0);
    expect(await t.prisma.cart.count()).toBe(3);
    // a client that sends its cookie back reuses its cart: no new row, not blocked by the cart-creation cap
    await add(ip, cookies[0]).expect(200);
    expect(await t.prisma.cart.count()).toBe(3);
    // another IP can still create carts; an IPv6 address shares its /64
    await add("198.51.100.51").expect(200);
    for (let i = 0; i < 2; i++) await add(`2001:db8:1:2::${i + 1}`).expect(200);
    await add("2001:db8:1:2:ffff::9").expect(200);
    await add("2001:db8:1:2:aaaa::9").expect(429);
  });

  it("POST /cart/items has its own per-IP limit even with a cookie", async () => {
    const ip = "198.51.100.60";
    const first = await add(ip).expect(200);
    const cookie = String(first.headers["set-cookie"]).split(";")[0];
    const statuses: number[] = [];
    for (let i = 0; i < 9; i++) statuses.push((await add(ip, cookie)).status);
    expect(statuses.slice(0, 7).every((s) => s === 200)).toBe(true);
    expect(statuses.slice(7)).toEqual([429, 429]);
  });

  it("POST /cart/coupon is limited (coupon guessing): the 3rd try in the window is 429", async () => {
    const ip = "198.51.100.70";
    const first = await add(ip).expect(200);
    const cookie = String(first.headers["set-cookie"]).split(";")[0];
    const coupon = (code: string) => t.http().post(`${API}/cart/coupon`).set("X-Forwarded-For", ip).set("Cookie", cookie).send({ code });
    expect((await coupon("NOPE0001")).status).toBe(422);
    expect((await coupon("NOPE0002")).status).toBe(422);
    const limited = await coupon("NOPE0003");
    expect(limited.status).toBe(429);
    expect(limited.body.code).toBe("RATE_LIMITED");
  });
});

describe("load shedding and admin image host policy", () => {
  it("answers 503 + Retry-After while the pool queue is too deep; health stays up; recovers when the queue drains", async () => {
    const t = await createTestApp({
      env: { DB_POOL_QUEUE_MAX: "2", LOAD_SHED_RETRY_AFTER_S: "7", THROTTLE_GLOBAL_LIMIT: "100000", PUBLIC_CACHE_ENABLED: "true" },
    });
    try {
      let waiting = 0;
      Object.defineProperty(t.prisma.pool, "waitingCount", { get: () => waiting, configurable: true });
      await t.http().get(`${API}/products`).expect(200); // now cached
      waiting = 3;
      // an uncached route is shed by the middleware ...
      const shed = await t.http().get(`${API}/cart`).expect(503);
      expect(shed.body).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
      expect(shed.headers["retry-after"]).toBe("7");
      // ... a public read that is already cached keeps working (no database needed), a MISS of one is shed with the same header
      await t.http().get(`${API}/products`).expect(200);
      const missShed = await t.http().get(`${API}/products?q=never-cached-before`).expect(503);
      expect(missShed.body).toMatchObject({ code: "SERVICE_UNAVAILABLE" });
      expect(missShed.headers["retry-after"]).toBe("7");
      await t.http().get("/health").expect(200);
      await t.http().get("/health/ready").expect(200);
      waiting = 2;
      await t.http().get(`${API}/products?q=never-cached-before`).expect(200);
    } finally {
      await t.close();
    }
  });

  it("the pool is really limited by configuration (DB_POOL_MAX) and uses the server-side statement timeout", async () => {
    const t = await createTestApp({ env: { DB_POOL_MAX: "3", DB_STATEMENT_TIMEOUT_MS: "1500" } });
    try {
      expect((t.prisma.pool as unknown as { options: { max: number } }).options.max).toBe(3);
      await expect(t.prisma.$queryRaw`SELECT pg_sleep(4)`).rejects.toThrow(/statement timeout|canceling statement/i);
      const [{ s }] = await t.prisma.$queryRaw<{ s: string }[]>`SELECT current_setting('statement_timeout') AS s`;
      expect(s).toBe("1500ms");
    } finally {
      await t.close();
    }
  });

  it("admin image URLs: /media/ paths and allow-listed https hosts only (MEDIA_ALLOWED_IMAGE_HOSTS)", async () => {
    const t = await createTestApp({
      env: { MEDIA_ALLOWED_IMAGE_HOSTS: "cdn.shop.example, *.images.example.org", THROTTLE_GLOBAL_LIMIT: "100000" },
    });
    try {
      await truncateAll(t.prisma);
      const adminEmail = email("admin");
      await createAdmin(t.prisma, { email: adminEmail, fullName: "Shop Admin", password: ADMIN_PASSWORD, resetPassword: false });
      const admin = t.agent();
      await admin.post(`${API}/auth/login`).send({ email: adminEmail, password: ADMIN_PASSWORD }).expect(200);
      const make = (slug: string, image: string) => admin.post(`${API}/admin/categories`).send({ slug, name: "ক্যাটাগরি", image });
      await make("c-ok-1", "https://cdn.shop.example/a.jpg").expect(201);
      await make("c-ok-2", "https://x.images.example.org/a.jpg").expect(201);
      await make("c-ok-3", "/media/2026/a.webp").expect(201);
      for (const [i, bad] of [
        "https://evil.example/a.jpg",
        "https://cdn.shop.example.evil.test/a.jpg",
        "http://cdn.shop.example/a.jpg",
        "https://images.example.org/a.jpg",
      ].entries()) {
        const r = await make(`c-bad-${i}`, bad).expect(400);
        expect(r.body.fieldErrors).toHaveProperty("image");
      }
    } finally {
      await t.close();
    }
  });
});
