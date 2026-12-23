/**
 * A03 auth e2e. Run:
 *   DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a03 npx jest --config test/jest-e2e.config.cjs --runInBand test/auth.e2e-spec.ts
 */
import { createAgent, createTestApp, truncateAll, type TestApp } from "./helpers";
import { hashToken } from "../src/modules/auth/crypto.util";
import { AuthEventsService } from "../src/modules/auth/auth-events.service";

const KEEP = ["roles", "permissions", "role_permissions", "shipping_methods", "shipping_rate_rules", "tax_rates", "business_settings"];
const ORIGIN = "http://localhost:3000";
const PASSWORD = "abc12345";
const SECRET_KEYS = /"(password|passwordHash|currentPassword|newPassword|token|tokenHash)"/;

let t: TestApp;
let seq = 0;
const email = (p = "user") => `${p}${++seq}-${Date.now()}@example.test`;
const registerBody = (e: string) => ({ fullName: "পরীক্ষা ব্যবহারকারী", email: e, phone: "+880 1712-345678", password: PASSWORD });

function cookieOf(res: { headers: Record<string, unknown> }): string | undefined {
  const raw = res.headers["set-cookie"] as string[] | undefined;
  return raw?.find((c) => c.startsWith("kb_session="));
}
function tokenFrom(url: unknown): string {
  const m = /token=([A-Za-z0-9_-]+)/.exec(String(url));
  if (!m) throw new Error(`no token in ${String(url)}`);
  return m[1];
}
async function latestMail(to: string, template: string) {
  const row = await t.prisma.emailOutbox.findFirst({ where: { to, template }, orderBy: { createdAt: "desc" } });
  if (!row) throw new Error(`no ${template} mail for ${to}`);
  return row;
}

beforeAll(async () => {
  t = await createTestApp({
    env: { THROTTLE_GLOBAL_LIMIT: "10000", THROTTLE_AUTH_LIMIT: "5", THROTTLE_AUTH_TTL_MS: "60000", THROTTLE_ENABLED: "true" },
  });
  await truncateAll(t.prisma, { except: KEEP });
});
afterAll(async () => {
  await t?.close();
});

describe("register -> verify -> login -> me -> logout", () => {
  it("runs the full journey", async () => {
    const a = t.agent();
    const e = email();
    const listener = jest.fn().mockResolvedValue(undefined);
    const off = t.app.get(AuthEventsService).onLogin(listener);

    const reg = await a.post("/api/v1/auth/register").send(registerBody(e.toUpperCase())).expect(201);
    expect(reg.body).toMatchObject({ email: e, phone: "01712345678", emailVerified: false, roles: ["customer"], permissions: [] });
    expect(JSON.stringify(reg.body)).not.toMatch(SECRET_KEYS);
    const cookie = cookieOf(reg)!;
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Path=\//);
    expect(cookie).not.toMatch(/Secure/);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0][0].userId).toBe(reg.body.id);

    // Only the hash is stored.
    const raw = /kb_session=([^;]+)/.exec(cookie)![1];
    const session = await t.prisma.session.findUnique({ where: { tokenHash: hashToken(decodeURIComponent(raw)) } });
    expect(session?.userId).toBe(reg.body.id);
    expect(await t.prisma.session.count({ where: { tokenHash: decodeURIComponent(raw) } })).toBe(0);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { email: e } });
    expect(user.passwordHash.startsWith("$argon2id$")).toBe(true);

    // Verification email captured in the outbox (never sent).
    const mail = await latestMail(e, "verify-email");
    expect(mail.status).toBe("CAPTURED");
    expect(mail.subject).toMatch(/যাচাই/);
    const vtoken = tokenFrom((mail.data as { verifyUrl: string }).verifyUrl);
    await t.http().post("/api/v1/auth/verify-email").send({ token: vtoken }).expect(200, { emailVerified: true });
    const reuse = await t.http().post("/api/v1/auth/verify-email").send({ token: vtoken }).expect(400);
    expect(reuse.body.code).toBe("TOKEN_INVALID");

    const me = await a.get("/api/v1/auth/me").expect(200);
    expect(me.body).toMatchObject({ id: reg.body.id, emailVerified: true });

    await a.post("/api/v1/auth/logout").expect(204);
    await a.get("/api/v1/auth/me").expect(401);

    const b = t.agent();
    const login = await b.post("/api/v1/auth/login").send({ email: e, password: PASSWORD }).expect(200);
    expect(login.body.email).toBe(e);
    expect(JSON.stringify(login.body)).not.toMatch(SECRET_KEYS);
    expect(listener).toHaveBeenCalledTimes(2);
    const me2 = await b.get("/api/v1/auth/me").expect(200);
    expect(me2.body.id).toBe(reg.body.id);
    off();
  });

  it("a failing login listener is logged, not swallowed into a failed login", async () => {
    const off = t.app.get(AuthEventsService).onLogin(async () => {
      throw new Error("merge failed");
    });
    const res = await t.agent().post("/api/v1/auth/register").send(registerBody(email())).expect(201);
    expect(res.body.id).toBeDefined();
    off();
  });
});

describe("register/login errors", () => {
  it("409 EMAIL_TAKEN on duplicate registration (case-insensitive)", async () => {
    const e = email();
    await t.agent().post("/api/v1/auth/register").send(registerBody(e)).expect(201);
    const dup = await t
      .agent()
      .post("/api/v1/auth/register")
      .send(registerBody(` ${e.toUpperCase()} `))
      .expect(409);
    expect(dup.body.code).toBe("EMAIL_TAKEN");
    expect(dup.body.fieldErrors.email).toBeDefined();
  });

  it("400 with Bengali field errors on invalid input", async () => {
    const res = await t
      .agent()
      .post("/api/v1/auth/register")
      .send({ fullName: "x", email: "bad", phone: "123", password: "short", role: "admin" })
      .expect(400);
    expect(res.body.code).toBe("VALIDATION_FAILED");
    expect(Object.keys(res.body.fieldErrors).sort()).toEqual(["email", "fullName", "password", "phone", "role"]);
  });

  it("same INVALID_CREDENTIALS for unknown email and wrong password", async () => {
    const e = email();
    await t.agent().post("/api/v1/auth/register").send(registerBody(e)).expect(201);
    const wrong = await t.agent().post("/api/v1/auth/login").send({ email: e, password: "wrong999" }).expect(401);
    const unknown = await t
      .agent()
      .post("/api/v1/auth/login")
      .send({ email: email("nobody"), password: "wrong999" })
      .expect(401);
    expect(wrong.body.code).toBe("INVALID_CREDENTIALS");
    expect(unknown.body.code).toBe("INVALID_CREDENTIALS");
    expect(wrong.body.message).toBe(unknown.body.message);
  });

  it("429 RATE_LIMITED with Retry-After after 5 login attempts per IP+email", async () => {
    const e = email("throttle");
    for (let i = 0; i < 5; i++) await t.agent().post("/api/v1/auth/login").send({ email: e, password: "wrong999" }).expect(401);
    const res = await t.agent().post("/api/v1/auth/login").send({ email: e, password: "wrong999" }).expect(429);
    expect(res.body.code).toBe("RATE_LIMITED");
    expect(Number(res.headers["retry-after"])).toBeGreaterThan(0);
    // Another email from the same IP is unaffected.
    await t
      .agent()
      .post("/api/v1/auth/login")
      .send({ email: email("other"), password: "wrong999" })
      .expect(401);
  });
});

describe("CSRF origin check", () => {
  it("rejects cross-site POST with a session cookie, and cookie-bearing POST without Origin/Referer", async () => {
    const reg = await t.agent().post("/api/v1/auth/register").send(registerBody(email())).expect(201);
    const cookie = cookieOf(reg)!.split(";")[0];
    expect(cookie).toContain("kb_session=");
    const evil = await t.http().post("/api/v1/auth/logout").set("Cookie", cookie).set("Origin", "https://evil.example.test").expect(403);
    expect(evil.body.code).toBe("FORBIDDEN");
    await t.http().post("/api/v1/auth/logout").set("Cookie", cookie).expect(403);
    await t.http().post("/api/v1/auth/logout").set("Cookie", cookie).set("Referer", `${ORIGIN}/account`).expect(204);
  });
  it("allows cookie-less server-to-server POST without Origin", async () => {
    await t
      .http()
      .post("/api/v1/auth/password-reset")
      .send({ email: email("s2s") })
      .expect(202);
  });
  it("agent without Origin and with a cookie is rejected", async () => {
    const reg = await t.agent().post("/api/v1/auth/register").send(registerBody(email())).expect(201);
    const noOrigin = createAgent(t.app.getHttpServer(), { origin: null });
    const cookie = cookieOf(reg)!.split(";")[0];
    await noOrigin
      .post("/api/v1/auth/change-password")
      .set("Cookie", cookie)
      .send({ currentPassword: PASSWORD, newPassword: "new12345" })
      .expect(403);
  });
});

describe("password reset", () => {
  it("always 202, token from outbox, single use, revokes all sessions", async () => {
    const e = email("reset");
    const a = t.agent();
    await a.post("/api/v1/auth/register").send(registerBody(e)).expect(201);
    const other = t.agent();
    await other.post("/api/v1/auth/login").send({ email: e, password: PASSWORD }).expect(200);

    await t
      .agent()
      .post("/api/v1/auth/password-reset")
      .send({ email: email("ghost") })
      .expect(202, { accepted: true });
    await t.agent().post("/api/v1/auth/password-reset").send({ email: e }).expect(202, { accepted: true });
    const mail = await latestMail(e, "password-reset");
    const token = tokenFrom((mail.data as { resetUrl: string }).resetUrl);
    const stored = await t.prisma.passwordResetToken.findFirstOrThrow({ where: { user: { email: e } }, orderBy: { createdAt: "desc" } });
    expect(stored.tokenHash).toBe(hashToken(token));
    expect(Math.abs(stored.expiresAt.getTime() - stored.createdAt.getTime() - 30 * 60_000)).toBeLessThan(2000);

    const weak = await t.agent().post("/api/v1/auth/password-reset/confirm").send({ token, password: "short" }).expect(400);
    expect(weak.body.fieldErrors.password).toBeDefined();
    await t.agent().post("/api/v1/auth/password-reset/confirm").send({ token, password: "newpass123" }).expect(204);
    const again = await t.agent().post("/api/v1/auth/password-reset/confirm").send({ token, password: "newpass456" }).expect(400);
    expect(again.body.code).toBe("TOKEN_INVALID");

    await a.get("/api/v1/auth/me").expect(401);
    await other.get("/api/v1/auth/me").expect(401);
    await t.agent().post("/api/v1/auth/login").send({ email: e, password: PASSWORD }).expect(401);
    await t.agent().post("/api/v1/auth/login").send({ email: e, password: "newpass123" }).expect(200);
    expect((await latestMail(e, "password-changed")).status).toBe("CAPTURED");
  });

  it("rejects an expired token", async () => {
    const e = email("expired");
    await t.agent().post("/api/v1/auth/register").send(registerBody(e)).expect(201);
    await t.agent().post("/api/v1/auth/password-reset").send({ email: e }).expect(202);
    const token = tokenFrom(((await latestMail(e, "password-reset")).data as { resetUrl: string }).resetUrl);
    await t.prisma.passwordResetToken.updateMany({
      where: { tokenHash: hashToken(token) },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const res = await t.agent().post("/api/v1/auth/password-reset/confirm").send({ token, password: "newpass123" }).expect(400);
    expect(res.body.code).toBe("TOKEN_INVALID");
  });
});

describe("change password and sessions", () => {
  it("change-password keeps the current session and revokes the others", async () => {
    const e = email("change");
    const a = t.agent();
    await a.post("/api/v1/auth/register").send(registerBody(e)).expect(201);
    const b = t.agent();
    await b.post("/api/v1/auth/login").send({ email: e, password: PASSWORD }).expect(200);

    const bad = await a.post("/api/v1/auth/change-password").send({ currentPassword: "wrong999", newPassword: "changed123" }).expect(400);
    expect(bad.body.fieldErrors.currentPassword).toBeDefined();
    await a.post("/api/v1/auth/change-password").send({ currentPassword: PASSWORD, newPassword: "changed123" }).expect(204);
    await a.get("/api/v1/auth/me").expect(200);
    await b.get("/api/v1/auth/me").expect(401);
    await t.agent().post("/api/v1/auth/login").send({ email: e, password: "changed123" }).expect(200);
  });

  it("lists sessions and revokes one; cannot revoke another user's session", async () => {
    const e = email("sess");
    const a = t.agent();
    await a.post("/api/v1/auth/register").send(registerBody(e)).expect(201);
    const b = t.agent();
    await b.post("/api/v1/auth/login").send({ email: e, password: PASSWORD }).expect(200);
    const list = await a.get("/api/v1/auth/sessions").expect(200);
    expect(list.body).toHaveLength(2);
    expect(list.body.filter((s: { current: boolean }) => s.current)).toHaveLength(1);
    expect(JSON.stringify(list.body)).not.toMatch(SECRET_KEYS);
    const otherId = list.body.find((s: { current: boolean }) => !s.current).id;

    const stranger = t.agent();
    await stranger.post("/api/v1/auth/register").send(registerBody(email())).expect(201);
    await stranger.delete(`/api/v1/auth/sessions/${otherId}`).expect(404);

    await a.delete(`/api/v1/auth/sessions/${otherId}`).expect(204);
    await b.get("/api/v1/auth/me").expect(401);
    await a.get("/api/v1/auth/me").expect(200);
    await a.delete("/api/v1/auth/sessions/not-a-uuid").expect(400);
  });

  it("expired sessions (idle or absolute) are rejected", async () => {
    const a = t.agent();
    const reg = await a.post("/api/v1/auth/register").send(registerBody(email())).expect(201);
    await t.prisma.session.updateMany({ where: { userId: reg.body.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await a.get("/api/v1/auth/me").expect(401);
    const b = t.agent();
    await b.post("/api/v1/auth/login").send({ email: reg.body.email, password: PASSWORD }).expect(200);
    await t.prisma.session.updateMany({
      where: { userId: reg.body.id, revokedAt: null },
      data: { expiresAt: new Date(Date.now() - 2000), absoluteExpiresAt: new Date(Date.now() - 1000) },
    });
    await b.get("/api/v1/auth/me").expect(401);
  });

  it("resend verification issues a new token and invalidates the old one", async () => {
    const e = email("resend");
    const a = t.agent();
    await a.post("/api/v1/auth/register").send(registerBody(e)).expect(201);
    const first = tokenFrom(((await latestMail(e, "verify-email")).data as { verifyUrl: string }).verifyUrl);
    await a.post("/api/v1/auth/verify-email/resend").expect(202);
    await t.http().post("/api/v1/auth/verify-email").send({ token: first }).expect(400);
    const second = tokenFrom(((await latestMail(e, "verify-email")).data as { verifyUrl: string }).verifyUrl);
    await t.http().post("/api/v1/auth/verify-email").send({ token: second }).expect(200);
    await t.http().post("/api/v1/auth/verify-email/resend").expect(401);
  });
});

describe("suspended users", () => {
  it("cannot log in and existing sessions stop working", async () => {
    const e = email("susp");
    const a = t.agent();
    const reg = await a.post("/api/v1/auth/register").send(registerBody(e)).expect(201);
    await t.prisma.user.update({ where: { id: reg.body.id }, data: { status: "SUSPENDED" } });
    await a.get("/api/v1/auth/me").expect(401);
    const wrong = await t.agent().post("/api/v1/auth/login").send({ email: e, password: "wrong999" }).expect(401);
    expect(wrong.body.code).toBe("INVALID_CREDENTIALS");
    const right = await t.agent().post("/api/v1/auth/login").send({ email: e, password: PASSWORD }).expect(403);
    expect(right.body.code).toBe("ACCOUNT_SUSPENDED");
  });
});

describe("default deny", () => {
  it("401 on protected routes without a session", async () => {
    for (const path of [
      "/api/v1/auth/me",
      "/api/v1/auth/sessions",
      "/api/v1/me/profile",
      "/api/v1/me/addresses",
      "/api/v1/admin/customers",
      "/api/v1/admin/roles",
    ]) {
      const res = await t.http().get(path).expect(401);
      expect(res.body.code).toBe("UNAUTHENTICATED");
    }
  });
  it("public health stays open", async () => {
    await t.http().get("/health").expect(200);
  });
});
