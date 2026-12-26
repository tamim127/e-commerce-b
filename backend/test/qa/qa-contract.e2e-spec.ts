/**
 * QA (Agent 09): cross-cutting API contract (engineering/API_CONTRACTS.md "Conventions").
 */
import { randomUUID } from "node:crypto";
import {
  PASSWORD,
  PREFIX,
  WEB_ORIGIN,
  client,
  expectErrorShape,
  findBadMoney,
  findSecrets,
  qaClose,
  raw,
  registerCustomer,
  uniqueEmail,
  uniquePhone,
} from "./qa-client";

afterAll(() => qaClose());

describe("QA-ERR error body and request id", () => {
  it("QA-ERR-001 unknown route: 404 NOT_FOUND with the error shape", async () => {
    const res = await (await raw()).get(`${PREFIX}/qa-no-such-route`);
    expect(res.status).toBe(404);
    expectErrorShape(res.body, "NOT_FOUND");
  });

  it("QA-ERR-002 X-Request-Id is echoed in header and error body", async () => {
    const id = randomUUID();
    const res = await (await raw()).get(`${PREFIX}/qa-no-such-route`).set("X-Request-Id", id);
    expect(res.headers["x-request-id"]).toBe(id);
    expect(res.body.requestId).toBe(id);
  });

  it("QA-ERR-003 request id is generated when absent", async () => {
    const res = await (await raw()).get(`${PREFIX}/products`);
    expect(res.headers["x-request-id"]).toEqual(expect.any(String));
  });

  it("QA-ERR-004 unknown product slug is 404 NOT_FOUND", async () => {
    const res = await (await raw()).get(`${PREFIX}/products/qa-nonexistent-slug`);
    expect(res.status).toBe(404);
    expectErrorShape(res.body, "NOT_FOUND");
  });

  it("QA-ERR-005 malformed JSON body is a 400, not a 500", async () => {
    const res = await (await raw()).post(`${PREFIX}/auth/login`).set("Content-Type", "application/json").send('{"email": ');
    expect(res.status).toBe(400);
    expectErrorShape(res.body);
  });
});

describe("QA-VAL validation", () => {
  it("QA-VAL-001 register with invalid fields: 400 VALIDATION_FAILED with fieldErrors keyed by DTO property", async () => {
    const res = await (
      await raw()
    )
      .post(`${PREFIX}/auth/register`)
      .send({ fullName: "", email: "not-an-email", phone: "123", password: "short" });
    expect(res.status).toBe(400);
    expectErrorShape(res.body, "VALIDATION_FAILED");
    expect(Object.keys(res.body.fieldErrors ?? {})).toEqual(expect.arrayContaining(["email", "phone", "password"]));
    for (const v of Object.values(res.body.fieldErrors)) expect(typeof v).toBe("string");
  });

  it("QA-VAL-002 unknown properties are rejected (forbidNonWhitelisted)", async () => {
    const res = await (
      await raw()
    )
      .post(`${PREFIX}/auth/register`)
      .send({ fullName: "কিউএ", email: uniqueEmail("wl"), phone: uniquePhone(), password: PASSWORD, roles: ["admin"] });
    expect(res.status).toBe(400);
    expectErrorShape(res.body, "VALIDATION_FAILED");
  });

  it("QA-VAL-003 registration cannot self-assign roles (mass assignment)", async () => {
    const agent = await client();
    const c = await registerCustomer(agent, "massassign");
    const me = await agent.get(`${PREFIX}/auth/me`);
    expect(me.status).toBe(200);
    expect(me.body.email).toBe(c.email);
    expect(me.body.permissions).toEqual([]);
  });

  it("QA-VAL-004 phone is normalised to 01XXXXXXXXX", async () => {
    const agent = await client();
    const email = uniqueEmail("phone");
    const res = await agent
      .post(`${PREFIX}/auth/register`)
      .send({ fullName: "কিউএ ফোন", email, phone: "+8801712345678", password: PASSWORD });
    expect(res.status).toBe(201);
    const me = await agent.get(`${PREFIX}/auth/me`);
    expect(me.body.phone).toBe("01712345678");
  });

  it("QA-VAL-005 duplicate email: 409 EMAIL_TAKEN", async () => {
    const agent = await client();
    const c = await registerCustomer(agent, "dup");
    const res = await (
      await raw()
    )
      .post(`${PREFIX}/auth/register`)
      .send({ fullName: "কিউএ", email: c.email.toUpperCase(), phone: uniquePhone(), password: PASSWORD });
    expect(res.status).toBe(409);
    expectErrorShape(res.body, "EMAIL_TAKEN");
  });
});

describe("QA-PAGE pagination", () => {
  it("QA-PAGE-001 list shape Page<T> with defaults page=1 pageSize=20", async () => {
    const res = await (await raw()).get(`${PREFIX}/products`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.objectContaining({ items: expect.any(Array), total: expect.any(Number), page: 1, pageSize: 20 }));
    expect(res.body.items.length).toBeLessThanOrEqual(20);
  });

  it("QA-PAGE-002 pageSize above 100 is rejected or capped at 100", async () => {
    const res = await (await raw()).get(`${PREFIX}/products?pageSize=1000`);
    if (res.status === 400) expectErrorShape(res.body, "VALIDATION_FAILED");
    else {
      expect(res.status).toBe(200);
      expect(res.body.pageSize).toBeLessThanOrEqual(100);
      expect(res.body.items.length).toBeLessThanOrEqual(100);
    }
  });

  it.each(["page=0", "page=-1", "pageSize=0", "page=abc", "sort=password", "sort=;DROP TABLE"])(
    "QA-PAGE-003 invalid query %s is 400",
    async (q) => {
      const res = await (await raw()).get(`${PREFIX}/products?${q}`);
      expect(res.status).toBe(400);
      expectErrorShape(res.body, "VALIDATION_FAILED");
    },
  );

  it("QA-PAGE-004 pages do not overlap and total is stable", async () => {
    const r = await raw();
    const a = await r.get(`${PREFIX}/products?page=1&pageSize=5&sort=newest`);
    const b = await r.get(`${PREFIX}/products?page=2&pageSize=5&sort=newest`);
    expect(a.body.total).toBe(b.body.total);
    const ids = new Set(a.body.items.map((p: { id: string }) => p.id));
    for (const p of b.body.items as Array<{ id: string }>) expect(ids.has(p.id)).toBe(false);
  });
});

describe("QA-MONEY money format", () => {
  it("QA-MONEY-001 catalogue and product detail money fields are numbers with <= 2 decimals", async () => {
    const r = await raw();
    const list = await r.get(`${PREFIX}/products?pageSize=50`);
    expect(list.status).toBe(200);
    expect(findBadMoney(list.body)).toEqual([]);
    for (const p of list.body.items.slice(0, 5) as Array<{ slug: string }>) {
      const d = await r.get(`${PREFIX}/products/${p.slug}`);
      expect(findBadMoney(d.body)).toEqual([]);
      expect(findSecrets(d.body)).toEqual([]);
    }
  });

  it("QA-MONEY-002 cart money fields: numbers, <= 2 decimals, subtotal = sum(lineTotal)", async () => {
    const agent = await client();
    const list = await agent.get(`${PREFIX}/products?pageSize=10&inStock=true`);
    const p = list.body.items[0];
    const add = await agent.post(`${PREFIX}/cart/items`).send({ productId: p.id, quantity: 3 });
    expect([200, 201]).toContain(add.status);
    const cart = await agent.get(`${PREFIX}/cart`);
    expect(findBadMoney(cart.body)).toEqual([]);
    const sumPaisa = (cart.body.lines as Array<{ lineTotal: number }>).reduce((s, l) => s + Math.round(l.lineTotal * 100), 0);
    expect(Math.round(cart.body.subtotal * 100)).toBe(sumPaisa);
  });

  it("QA-MONEY-003 dates are ISO 8601 UTC", async () => {
    const agent = await client();
    await registerCustomer(agent, "dates");
    const s = await agent.get(`${PREFIX}/auth/sessions`);
    expect(s.status).toBe(200);
    const text = JSON.stringify(s.body);
    const dates = text.match(/"\d{4}-\d{2}-\d{2}T[^"]+"/g) ?? [];
    expect(dates.length).toBeGreaterThan(0);
    for (const d of dates) expect(d).toMatch(/Z"$/);
  });
});

describe("QA-CSRF origin rule", () => {
  it("QA-CSRF-001 state-changing request from a foreign Origin is rejected (403)", async () => {
    const res = await (
      await raw("http://evil.example")
    )
      .post(`${PREFIX}/auth/login`)
      .send({ email: uniqueEmail("csrf"), password: PASSWORD });
    expect(res.status).toBe(403);
    expectErrorShape(res.body);
  });

  it("QA-CSRF-002 foreign Referer without Origin is rejected (403)", async () => {
    const res = await (await raw(null)).post(`${PREFIX}/contact`).set("Referer", "http://evil.example/page").send({});
    expect(res.status).toBe(403);
  });

  it("QA-CSRF-003 look-alike host (suffix attack) is rejected", async () => {
    const host = new URL(WEB_ORIGIN);
    const res = await (
      await raw(`${host.protocol}//${host.hostname}.evil.example:${host.port || 80}`)
    )
      .post(`${PREFIX}/auth/logout`)
      .send({});
    expect(res.status).toBe(403);
  });

  it("QA-CSRF-004 GET requests are not blocked by the Origin rule", async () => {
    const res = await (await raw("http://evil.example")).get(`${PREFIX}/products`);
    expect(res.status).toBe(200);
  });

  it("QA-CSRF-005 CORS does not allow foreign origins with credentials", async () => {
    const res = await (await raw("http://evil.example")).get(`${PREFIX}/products`);
    expect(res.headers["access-control-allow-origin"]).not.toBe("http://evil.example");
    expect(res.headers["access-control-allow-origin"]).not.toBe("*");
  });
});

describe("QA-SEC secrets and headers", () => {
  it("QA-SEC-001 auth responses never contain password hashes, tokens or secrets", async () => {
    const agent = await client();
    const email = uniqueEmail("secrets");
    const reg = await agent
      .post(`${PREFIX}/auth/register`)
      .send({ fullName: "কিউএ গোপন", email, phone: uniquePhone(), password: PASSWORD });
    const me = await agent.get(`${PREFIX}/auth/me`);
    const sessions = await agent.get(`${PREFIX}/auth/sessions`);
    const login = await (await client()).post(`${PREFIX}/auth/login`).send({ email, password: PASSWORD });
    for (const res of [reg, me, sessions, login]) {
      expect(findSecrets(res.body)).toEqual([]);
      expect(JSON.stringify(res.body)).not.toContain(PASSWORD);
    }
    const cookie = String(reg.headers["set-cookie"] ?? "");
    const token = cookie.match(/kb_session=([^;]+)/)?.[1];
    expect(token).toBeTruthy();
    for (const res of [reg, me, sessions, login]) expect(JSON.stringify(res.body)).not.toContain(token!);
  });

  it("QA-SEC-002 session cookie flags: HttpOnly, SameSite=Lax, Path=/", async () => {
    const agent = await client();
    const res = await agent
      .post(`${PREFIX}/auth/register`)
      .send({ fullName: "কিউএ কুকি", email: uniqueEmail("cookie"), phone: uniquePhone(), password: PASSWORD });
    const cookie = ([] as string[]).concat(res.headers["set-cookie"] ?? []).find((c) => c.startsWith("kb_session="));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//i);
  });

  it("QA-SEC-003 login failures are generic (no user enumeration)", async () => {
    const agent = await client();
    const c = await registerCustomer(agent, "enum");
    const r = await raw();
    const wrongPw = await r.post(`${PREFIX}/auth/login`).send({ email: c.email, password: "Wrong123456" });
    const noUser = await r.post(`${PREFIX}/auth/login`).send({ email: uniqueEmail("nouser"), password: "Wrong123456" });
    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body.code).toBe(noUser.body.code);
    expect(wrongPw.body.message).toBe(noUser.body.message);
  });

  it("QA-SEC-004 security headers present, X-Powered-By absent", async () => {
    const res = await (await raw()).get(`${PREFIX}/products`);
    expect(res.headers["x-powered-by"]).toBeUndefined();
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("QA-SEC-005 health endpoints are unprefixed and public", async () => {
    const r = await raw();
    expect((await r.get("/health")).status).toBe(200);
    expect([200, 503]).toContain((await r.get("/health/ready")).status);
  });

  it("QA-SEC-006 SQL/HTML injection in search is handled as text", async () => {
    const r = await raw();
    for (const q of ["' OR 1=1 --", "<script>alert(1)</script>", "%", "_", "\\"]) {
      const res = await r.get(`${PREFIX}/products?q=${encodeURIComponent(q)}`);
      expect(res.status).toBe(200);
    }
  });

  it("QA-SEC-007 another customer's order is not readable (IDOR)", async () => {
    const a = await client();
    await registerCustomer(a, "idor-a");
    const b = await client();
    await registerCustomer(b, "idor-b");
    const products = await a.get(`${PREFIX}/products?pageSize=5&inStock=true`);
    await a.post(`${PREFIX}/cart/items`).send({ productId: products.body.items[0].id, quantity: 1 });
    const methods = await a.get(`${PREFIX}/shipping/methods`);
    const methodList = Array.isArray(methods.body) ? methods.body : methods.body.items;
    const phone = uniquePhone();
    const addr = { fullName: "কিউএ ক্রেতা", phone, division: "ঢাকা", district: "ঢাকা", upazila: "ধানমন্ডি", addressLine: "বাড়ি ১, রোড ১" };
    const order = await a
      .post(`${PREFIX}/orders`)
      .set("Idempotency-Key", randomUUID())
      .send({
        customer: { fullName: addr.fullName, email: uniqueEmail("idor-o"), phone },
        shippingAddress: addr,
        shippingMethodId: methodList[0].id,
        paymentMethod: "cod",
      });
    expect([200, 201]).toContain(order.status);
    const num = order.body.orderNumber as string;
    expect((await a.get(`${PREFIX}/me/orders/${num}`)).status).toBe(200);
    expect((await b.get(`${PREFIX}/me/orders/${num}`)).status).toBe(404);
    expect((await b.post(`${PREFIX}/me/orders/${num}/cancel`).send({})).status).toBe(404);
    const anon = await (await raw()).get(`${PREFIX}/orders/${num}/payment-status`);
    expect([401, 403, 404]).toContain(anon.status);
    const list = await b.get(`${PREFIX}/me/orders`);
    expect(JSON.stringify(list.body)).not.toContain(num);
  });
});
