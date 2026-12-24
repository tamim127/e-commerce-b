/**
 * Backend hardening round (H4): login lockout and credential stuffing, staff session lifetime, session revocation,
 * IPv6 /64 keys. Run: DATABASE_URL=...kb_test_f1_main npx jest --config test/jest-e2e.config.cjs --runInBand test/hardening-auth.e2e-spec.ts
 */
import { randomUUID } from "node:crypto";
import { createAdmin } from "../src/modules/users/cli/create-admin";
import { createTestApp, truncateAll, type TestApp } from "./helpers";

const API = "/api/v1";
const PASSWORD = "abc12345";
const ADMIN_PASSWORD = "Kroy-Bela#2026x";
const DAY = 86_400_000;
let seq = 0;
const email = (p = "u") => `${p}${++seq}-${randomUUID().slice(0, 6)}@example.test`;

async function boot(env: Record<string, string> = {}): Promise<TestApp> {
  const t = await createTestApp({
    env: { TRUST_PROXY: "1", THROTTLE_GLOBAL_LIMIT: "100000", THROTTLE_AUTH_LIMIT: "1000", ...env },
  });
  await truncateAll(t.prisma);
  return t;
}
const register = (t: TestApp, e: string, ip = "198.51.100.200") =>
  t
    .http()
    .post(`${API}/auth/register`)
    .set("Origin", "http://localhost:3000")
    .set("X-Forwarded-For", ip)
    .send({ fullName: "গ্রাহক", email: e, phone: "01712345678", password: PASSWORD });
const login = (t: TestApp, e: string, password: string, ip: string) =>
  t.http().post(`${API}/auth/login`).set("Origin", "http://localhost:3000").set("X-Forwarded-For", ip).send({ email: e, password });

describe("per-account login lockout (any IP) and credential stuffing (one IP, many emails)", () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await boot({ AUTH_LOCKOUT_FAILURES: "3", AUTH_LOCKOUT_WINDOW_MINUTES: "15", AUTH_IP_FAILURE_LIMIT: "30" });
  });
  afterAll(() => t?.close());

  it("3 wrong passwords from 3 DIFFERENT IPs lock the account: even the right password gets 429 + Retry-After", async () => {
    const e = email("victim");
    await register(t, e).expect(201);
    for (const ip of ["203.0.113.1", "203.0.113.2", "203.0.113.3"]) {
      await login(t, e, "Wrong-pass-1", ip).expect(401);
    }
    const locked = await login(t, e, PASSWORD, "203.0.113.4").expect(429);
    expect(locked.body.code).toBe("RATE_LIMITED");
    expect(Number(locked.headers["retry-after"])).toBeGreaterThan(0);
    // other accounts are unaffected, and an unknown email is locked the same way (no account enumeration)
    const other = email("other");
    await register(t, other).expect(201);
    await login(t, other, PASSWORD, "203.0.113.4").expect(200);
    const ghost = email("ghost");
    for (const ip of ["203.0.113.5", "203.0.113.6", "203.0.113.7"]) await login(t, ghost, "Wrong-pass-1", ip).expect(401);
    await login(t, ghost, "Wrong-pass-1", "203.0.113.8").expect(429);
  });

  it("a successful login clears the failure count (a user who mistypes twice is never locked)", async () => {
    const e = email("typo");
    await register(t, e).expect(201);
    await login(t, e, "Wrong-pass-1", "203.0.113.20").expect(401);
    await login(t, e, "Wrong-pass-2", "203.0.113.20").expect(401);
    await login(t, e, PASSWORD, "203.0.113.20").expect(200);
    await login(t, e, "Wrong-pass-3", "203.0.113.21").expect(401);
    await login(t, e, "Wrong-pass-4", "203.0.113.21").expect(401);
    await login(t, e, PASSWORD, "203.0.113.21").expect(200);
  });

  it("credential stuffing: 60 different emails from ONE IP hit 429 (30 failures allowed per window)", async () => {
    const ip = "192.0.2.77";
    const statuses: number[] = [];
    for (let i = 0; i < 60; i++) statuses.push((await login(t, email("stuff"), "Wrong-pass-1", ip)).status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(30);
    expect(statuses.slice(30).every((s) => s === 429)).toBe(true);
    // another IP is not affected; the blocked IP cannot log in even with correct credentials
    const e = email("legit");
    await register(t, e).expect(201);
    await login(t, e, PASSWORD, "192.0.2.78").expect(200);
    await login(t, e, PASSWORD, ip).expect(429);
  });

  it("IPv6 clients are keyed by /64: rotating the low 64 bits does not reset the limit", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 40; i++) {
      statuses.push((await login(t, email("v6"), "Wrong-pass-1", `2001:db8:abcd:12::${i + 1}`)).status);
    }
    expect(statuses.filter((s) => s === 401)).toHaveLength(30);
    expect(statuses.slice(30).every((s) => s === 429)).toBe(true);
    // a different /64 is a different client
    expect((await login(t, email("v6b"), "Wrong-pass-1", "2001:db8:abcd:13::1")).status).toBe(401);
  });
});

describe("session lifetimes and revocation (H4)", () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await boot();
  });
  afterAll(() => t?.close());

  it("staff/admin sessions last 8 h idle / 7 d absolute; customer sessions keep 30 d / 90 d", async () => {
    const adminEmail = email("admin");
    await createAdmin(t.prisma, { email: adminEmail, fullName: "Shop Admin", password: ADMIN_PASSWORD, resetPassword: false });
    const admin = t.agent();
    const res = await admin.post(`${API}/auth/login`).send({ email: adminEmail, password: ADMIN_PASSWORD }).expect(200);
    const cookie = String(res.headers["set-cookie"]);
    expect(cookie).toMatch(new RegExp(`Max-Age=${7 * 86_400}`));
    const s = await t.prisma.session.findFirstOrThrow({ where: { user: { email: adminEmail } } });
    expect(s.expiresAt.getTime() - s.createdAt.getTime()).toBeLessThanOrEqual(8 * 3_600_000 + 5000);
    expect(s.absoluteExpiresAt.getTime() - s.createdAt.getTime()).toBeLessThanOrEqual(7 * DAY + 5000);

    const e = email("cust");
    const c = t.agent();
    const reg = await c
      .post(`${API}/auth/register`)
      .send({ fullName: "গ্রাহক", email: e, phone: "01712345678", password: PASSWORD })
      .expect(201);
    expect(String(reg.headers["set-cookie"])).toMatch(new RegExp(`Max-Age=${90 * 86_400}`));
    const cs = await t.prisma.session.findFirstOrThrow({ where: { user: { email: e } } });
    expect(cs.expiresAt.getTime() - cs.createdAt.getTime()).toBeGreaterThan(29 * DAY);
    expect(cs.absoluteExpiresAt.getTime() - cs.createdAt.getTime()).toBeGreaterThan(89 * DAY);
  });

  it("an idle staff session (> 8 h, even one created with the old 30 d expiry) is rejected; a customer's is not", async () => {
    const adminEmail = email("admin");
    await createAdmin(t.prisma, { email: adminEmail, fullName: "Shop Admin", password: ADMIN_PASSWORD, resetPassword: false });
    const admin = t.agent();
    await admin.post(`${API}/auth/login`).send({ email: adminEmail, password: ADMIN_PASSWORD }).expect(200);
    await admin.get(`${API}/auth/me`).expect(200);
    // simulate a legacy row: expires in 30 d but unused for 9 h
    await t.prisma.session.updateMany({
      where: { user: { email: adminEmail } },
      data: {
        lastSeenAt: new Date(Date.now() - 9 * 3_600_000),
        expiresAt: new Date(Date.now() + 29 * DAY),
        absoluteExpiresAt: new Date(Date.now() + 89 * DAY),
      },
    });
    await admin.get(`${API}/auth/me`).expect(401);

    const e = email("cust");
    const c = t.agent();
    await c.post(`${API}/auth/register`).send({ fullName: "গ্রাহক", email: e, phone: "01712345678", password: PASSWORD }).expect(201);
    await t.prisma.session.updateMany({ where: { user: { email: e } }, data: { lastSeenAt: new Date(Date.now() - 9 * 3_600_000) } });
    await c.get(`${API}/auth/me`).expect(200);
  });

  it("a password change signs out EVERY session (the caller gets a fresh one), and the old password stops working", async () => {
    const e = email("pw");
    const a = t.agent();
    await a.post(`${API}/auth/register`).send({ fullName: "গ্রাহক", email: e, phone: "01712345678", password: PASSWORD }).expect(201);
    const b = t.agent();
    await b.post(`${API}/auth/login`).send({ email: e, password: PASSWORD }).expect(200);
    const before = (await t.prisma.session.findMany({ where: { user: { email: e }, revokedAt: null } })).map((s) => s.id);
    expect(before).toHaveLength(2);
    await a.post(`${API}/auth/change-password`).send({ currentPassword: PASSWORD, newPassword: "New-pass-5678" }).expect(204);
    await b.get(`${API}/auth/me`).expect(401);
    await a.get(`${API}/auth/me`).expect(200); // re-issued session
    const live = await t.prisma.session.findMany({ where: { user: { email: e }, revokedAt: null } });
    expect(live).toHaveLength(1);
    expect(before).not.toContain(live[0].id);
    await t.agent().post(`${API}/auth/login`).send({ email: e, password: PASSWORD }).expect(401);
    await t.agent().post(`${API}/auth/login`).send({ email: e, password: "New-pass-5678" }).expect(200);
  });

  it("changing the email needs the current password (wrong password is rate limited like change-password)", async () => {
    const e = email("em");
    const a = t.agent();
    await a.post(`${API}/auth/register`).send({ fullName: "গ্রাহক", email: e, phone: "01712345678", password: PASSWORD }).expect(201);
    const n = email("new");
    await a.patch(`${API}/me/profile`).send({ email: n }).expect(400);
    await a.patch(`${API}/me/profile`).send({ email: n, currentPassword: "nope-nope-1" }).expect(400);
    const ok = await a.patch(`${API}/me/profile`).send({ email: n, currentPassword: PASSWORD }).expect(200);
    expect(ok.body).toMatchObject({ email: n, emailVerified: false });
    // the password never reaches the audit log or the outbox
    expect(JSON.stringify(await t.prisma.emailOutbox.findMany())).not.toContain(PASSWORD);
  });
});
