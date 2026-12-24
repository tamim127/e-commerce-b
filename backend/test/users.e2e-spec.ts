/**
 * A03 users/roles e2e. Run:
 *   DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a03 npx jest --config test/jest-e2e.config.cjs --runInBand test/users.e2e-spec.ts
 */
import type TestAgent from "supertest/lib/agent";
import { createTestApp, truncateAll, type TestApp } from "./helpers";
import { createAdmin } from "../src/modules/users/cli/create-admin";

const KEEP = ["roles", "permissions", "role_permissions", "shipping_methods", "shipping_rate_rules", "tax_rates", "business_settings"];
const PASSWORD = "abc12345";
const ADMIN_PASSWORD = "Kroy-Bela#2026x";

let t: TestApp;
let seq = 0;
const email = (p = "u") => `${p}${++seq}-${Date.now()}@example.test`;
const address = {
  label: "বাসা",
  fullName: "রহিম উদ্দিন",
  phone: "01812345678",
  division: "ঢাকা",
  district: "ঢাকা",
  upazila: "ধানমন্ডি",
  addressLine: "বাড়ি ১২, রোড ৫, ধানমন্ডি",
};

async function customer(): Promise<{ agent: TestAgent; id: string; email: string }> {
  // (role changes end the user's sessions: tests that grant roles sign in again afterwards)
  const agent = t.agent();
  const e = email("cust");
  const res = await agent
    .post("/api/v1/auth/register")
    .send({ fullName: "গ্রাহক", email: e, phone: "01712345678", password: PASSWORD })
    .expect(201);
  return { agent, id: res.body.id, email: e };
}
async function staffWithRole(role: string): Promise<{ agent: TestAgent; id: string }> {
  const c = await customer();
  const r = await t.prisma.role.findUniqueOrThrow({ where: { name: role } });
  await t.prisma.userRole.create({ data: { userId: c.id, roleId: r.id } });
  return { agent: c.agent, id: c.id };
}
async function admin(): Promise<{ agent: TestAgent; id: string }> {
  const e = email("admin");
  const { userId } = await createAdmin(t.prisma, { email: e, fullName: "Shop Admin", password: ADMIN_PASSWORD, resetPassword: false });
  const agent = t.agent();
  await agent.post("/api/v1/auth/login").send({ email: e, password: ADMIN_PASSWORD }).expect(200);
  return { agent, id: userId };
}

beforeAll(async () => {
  t = await createTestApp({ env: { THROTTLE_GLOBAL_LIMIT: "10000", THROTTLE_AUTH_LIMIT: "50" } });
  await truncateAll(t.prisma, { except: KEEP });
  // roles are kept (seeded reference data); drop custom roles left by earlier runs.
  await t.prisma.role.deleteMany({ where: { isSystem: false } });
});
afterAll(async () => {
  await t?.close();
});

describe("/me/profile", () => {
  it("reads and updates; email change clears verification and sends a new email", async () => {
    const c = await customer();
    const p = await c.agent.get("/api/v1/me/profile").expect(200);
    expect(p.body).toMatchObject({ id: c.id, email: c.email, phone: "01712345678", emailVerified: false });
    await t.prisma.user.update({ where: { id: c.id }, data: { emailVerifiedAt: new Date() } });

    const newEmail = email("changed");
    // Re-authentication (audit M3): an email change needs the CURRENT password; a session cookie alone is not enough.
    const missing = await c.agent.patch("/api/v1/me/profile").send({ email: newEmail }).expect(400);
    expect(missing.body.fieldErrors).toHaveProperty("currentPassword");
    const wrong = await c.agent.patch("/api/v1/me/profile").send({ email: newEmail, currentPassword: "wrong-password-1" }).expect(400);
    expect(wrong.body.fieldErrors).toHaveProperty("currentPassword");
    expect((await t.prisma.user.findUniqueOrThrow({ where: { id: c.id } })).email).toBe(c.email);
    // a second browser of the same account
    const other = t.agent();
    await other.post("/api/v1/auth/login").send({ email: c.email, password: PASSWORD }).expect(200);
    // name/phone changes do not need the password
    await c.agent.patch("/api/v1/me/profile").send({ fullName: "শুধু নাম" }).expect(200);

    const upd = await c.agent
      .patch("/api/v1/me/profile")
      .send({ fullName: "নতুন নাম", phone: "০১৯১২৩৪৫৬৭৮", email: newEmail.toUpperCase(), currentPassword: PASSWORD })
      .expect(200);
    // other sessions are signed out by an email change, the current one survives
    await other.get("/api/v1/auth/me").expect(401);
    await c.agent.get("/api/v1/auth/me").expect(200);
    expect(upd.body).toMatchObject({ fullName: "নতুন নাম", phone: "01912345678", email: newEmail, emailVerified: false });
    expect(await t.prisma.emailOutbox.count({ where: { to: newEmail, template: "verify-email" } })).toBe(1);

    const second = await customer();
    const dup = await c.agent.patch("/api/v1/me/profile").send({ email: second.email, currentPassword: PASSWORD }).expect(409);
    expect(dup.body.code).toBe("EMAIL_TAKEN");
    await c.agent.patch("/api/v1/me/profile").send({ status: "ACTIVE" }).expect(400);
  });
});

describe("/me/addresses", () => {
  it("CRUD with a single default and ownership checks", async () => {
    const c = await customer();
    const first = await c.agent.post("/api/v1/me/addresses").send(address).expect(201);
    expect(first.body.isDefault).toBe(true);
    const second = await c.agent
      .post("/api/v1/me/addresses")
      .send({ ...address, label: "অফিস", phone: "+8801712345679" })
      .expect(201);
    expect(second.body).toMatchObject({ isDefault: false, phone: "01712345679" });

    await c.agent.post(`/api/v1/me/addresses/${second.body.id}/default`).expect(200);
    let list = (await c.agent.get("/api/v1/me/addresses").expect(200)).body;
    expect(list.filter((a: { isDefault: boolean }) => a.isDefault).map((a: { id: string }) => a.id)).toEqual([second.body.id]);

    const third = await c.agent
      .post("/api/v1/me/addresses")
      .send({ ...address, isDefault: true })
      .expect(201);
    list = (await c.agent.get("/api/v1/me/addresses").expect(200)).body;
    expect(list.filter((a: { isDefault: boolean }) => a.isDefault).map((a: { id: string }) => a.id)).toEqual([third.body.id]);

    const upd = await c.agent.patch(`/api/v1/me/addresses/${first.body.id}`).send({ addressLine: "বাড়ি ৯৯, রোড ১, গুলশান" }).expect(200);
    expect(upd.body.addressLine).toBe("বাড়ি ৯৯, রোড ১, গুলশান");
    const bad = await c.agent.patch(`/api/v1/me/addresses/${first.body.id}`).send({ addressLine: "ছোট" }).expect(400);
    expect(bad.body.fieldErrors.addressLine).toBeDefined();

    // Ownership: another customer sees 404 for every operation.
    const o = await customer();
    await o.agent.patch(`/api/v1/me/addresses/${first.body.id}`).send({ label: "x" }).expect(404);
    await o.agent.delete(`/api/v1/me/addresses/${first.body.id}`).expect(404);
    await o.agent.post(`/api/v1/me/addresses/${first.body.id}/default`).expect(404);
    expect((await o.agent.get("/api/v1/me/addresses").expect(200)).body).toEqual([]);

    // Deleting the default promotes another address.
    await c.agent.delete(`/api/v1/me/addresses/${third.body.id}`).expect(204);
    list = (await c.agent.get("/api/v1/me/addresses").expect(200)).body;
    expect(list).toHaveLength(2);
    expect(list.filter((a: { isDefault: boolean }) => a.isDefault)).toHaveLength(1);
  });
});

describe("admin: authorization", () => {
  it("customers get 403 on admin routes; support can read customers but not write or manage roles", async () => {
    const c = await customer();
    for (const path of ["/api/v1/admin/customers", "/api/v1/admin/roles", "/api/v1/admin/permissions", "/api/v1/admin/staff"]) {
      const res = await c.agent.get(path).expect(403);
      expect(res.body.code).toBe("FORBIDDEN");
    }
    const s = await staffWithRole("support");
    await s.agent.get("/api/v1/admin/customers").expect(200);
    await s.agent.patch(`/api/v1/admin/customers/${c.id}/status`).send({ status: "SUSPENDED" }).expect(403);
    await s.agent.get("/api/v1/admin/roles").expect(403);
  });
});

describe("admin: customers", () => {
  it("lists, searches, shows detail and suspends (revoking sessions, audited)", async () => {
    const a = await admin();
    const c = await customer();
    await c.agent.post("/api/v1/me/addresses").send(address).expect(201);

    const list = await a.agent
      .get("/api/v1/admin/customers")
      .query({ q: c.email.slice(0, 12), pageSize: 5 })
      .expect(200);
    expect(list.body).toMatchObject({ page: 1, pageSize: 5 });
    const item = list.body.items.find((i: { id: string }) => i.id === c.id);
    expect(item).toMatchObject({ email: c.email, status: "ACTIVE", orderCount: 0 });
    expect(JSON.stringify(list.body)).not.toMatch(/passwordHash/);
    // Admins (staff) also hold the customer role from the CLI, but are listed under /admin/staff.
    await a.agent.get("/api/v1/admin/customers").query({ pageSize: 101 }).expect(400);

    const detail = await a.agent.get(`/api/v1/admin/customers/${c.id}`).expect(200);
    expect(detail.body).toMatchObject({ id: c.id, roles: ["customer"], orderCount: 0, recentOrders: [] });
    expect(detail.body.addresses).toHaveLength(1);
    await a.agent.get("/api/v1/admin/customers/00000000-0000-4000-8000-000000000000").expect(404);

    const s = await a.agent.patch(`/api/v1/admin/customers/${c.id}/status`).send({ status: "SUSPENDED", reason: "test" }).expect(200);
    expect(s.body).toMatchObject({ status: "SUSPENDED", revokedSessions: 1 });
    await c.agent.get("/api/v1/auth/me").expect(401);
    const log = await t.prisma.auditLog.findFirstOrThrow({ where: { action: "user.status_change", entityId: c.id } });
    expect(log.actorId).toBe(a.id);
    expect(log.metadata).toMatchObject({ from: "ACTIVE", to: "SUSPENDED", reason: "test" });

    const filtered = await a.agent.get("/api/v1/admin/customers").query({ status: "SUSPENDED" }).expect(200);
    expect(filtered.body.items.map((i: { id: string }) => i.id)).toContain(c.id);

    await a.agent.patch(`/api/v1/admin/customers/${c.id}/status`).send({ status: "ACTIVE" }).expect(200);
    await t.agent().post("/api/v1/auth/login").send({ email: c.email, password: PASSWORD }).expect(200);

    // Nobody changes their own status.
    await a.agent.patch(`/api/v1/admin/customers/${a.id}/status`).send({ status: "SUSPENDED" }).expect(403);
  });
});

describe("admin: roles", () => {
  it("lists roles/permissions, creates/updates/deletes custom roles, protects system roles, audits", async () => {
    const a = await admin();
    const roles = (await a.agent.get("/api/v1/admin/roles").expect(200)).body as Array<{
      name: string;
      isSystem: boolean;
      id: string;
      permissions: string[];
    }>;
    expect(
      roles
        .filter((r) => r.isSystem)
        .map((r) => r.name)
        .sort(),
    ).toEqual(["admin", "catalog_manager", "customer", "order_manager", "support"]);
    const perms = (await a.agent.get("/api/v1/admin/permissions").expect(200)).body as Array<{ key: string }>;
    expect(perms.map((p) => p.key)).toEqual(expect.arrayContaining(["*", "orders:read", "roles:manage"]));

    const created = await a.agent
      .post("/api/v1/admin/roles")
      .send({ name: "warehouse", description: "গুদাম", permissions: ["inventory:read", "inventory:write"] })
      .expect(201);
    expect(created.body).toMatchObject({
      name: "warehouse",
      isSystem: false,
      permissions: ["inventory:read", "inventory:write"],
      userCount: 0,
    });
    const dup = await a.agent.post("/api/v1/admin/roles").send({ name: "warehouse", permissions: [] }).expect(409);
    expect(dup.body.fieldErrors.name).toBeDefined();
    const unknown = await a.agent
      .post("/api/v1/admin/roles")
      .send({ name: "bogus", permissions: ["orders:destroy"] })
      .expect(400);
    expect(unknown.body.fieldErrors.permissions).toMatch(/orders:destroy/);

    const upd = await a.agent
      .patch(`/api/v1/admin/roles/${created.body.id}`)
      .send({ permissions: ["inventory:read"] })
      .expect(200);
    expect(upd.body.permissions).toEqual(["inventory:read"]);

    const sys = roles.find((r) => r.name === "support")!;
    expect((await a.agent.patch(`/api/v1/admin/roles/${sys.id}`).send({ description: "x" }).expect(403)).body.code).toBe("ROLE_PROTECTED");
    await a.agent.delete(`/api/v1/admin/roles/${sys.id}`).expect(403);

    // In use -> 409, then unassign and delete.
    const c = await customer();
    await a.agent
      .put(`/api/v1/admin/users/${c.id}/roles`)
      .send({ roleIds: [created.body.id, roles.find((r) => r.name === "customer")!.id] })
      .expect(200);
    expect((await a.agent.delete(`/api/v1/admin/roles/${created.body.id}`).expect(409)).body.code).toBe("ROLE_IN_USE");
    await a.agent
      .put(`/api/v1/admin/users/${c.id}/roles`)
      .send({ roleIds: [roles.find((r) => r.name === "customer")!.id] })
      .expect(200);
    await a.agent.delete(`/api/v1/admin/roles/${created.body.id}`).expect(204);

    const actions = (await t.prisma.auditLog.findMany({ where: { actorId: a.id }, select: { action: true } })).map((x) => x.action);
    expect(actions).toEqual(expect.arrayContaining(["role.create", "role.update", "role.delete", "user.roles_change"]));
  });

  it("assigning roles: grants permissions, shows in staff list, blocks self-change, escalation and last-admin removal", async () => {
    const a = await admin();
    const roles = (await a.agent.get("/api/v1/admin/roles").expect(200)).body as Array<{ name: string; id: string }>;
    const id = (n: string) => roles.find((r) => r.name === n)!.id;
    const c = await customer();

    const res = await a.agent
      .put(`/api/v1/admin/users/${c.id}/roles`)
      .send({ roleIds: [id("customer"), id("order_manager")] })
      .expect(200);
    expect(res.body.roles).toEqual(["customer", "order_manager"]);
    // H4: a role change ends every session of that user; the new login carries the new permissions.
    await c.agent.get("/api/v1/auth/me").expect(401);
    await c.agent.post("/api/v1/auth/login").send({ email: c.email, password: PASSWORD }).expect(200);
    const me = await c.agent.get("/api/v1/auth/me").expect(200);
    expect(me.body.permissions).toEqual(expect.arrayContaining(["orders:read", "orders:write"]));
    await c.agent.get("/api/v1/admin/customers").expect(200);

    const staff = await a.agent.get("/api/v1/admin/staff").expect(200);
    expect(staff.body.items.map((s: { id: string }) => s.id)).toEqual(expect.arrayContaining([a.id, c.id]));

    await a.agent.put(`/api/v1/admin/users/${a.id}/roles`).send({ roleIds: [] }).expect(403);
    await a.agent
      .put(`/api/v1/admin/users/${c.id}/roles`)
      .send({ roleIds: ["00000000-0000-4000-8000-000000000000"] })
      .expect(400);

    // A non-"*" manager cannot grant admin.
    const mgrRole = await a.agent
      .post("/api/v1/admin/roles")
      .send({ name: `rolemgr${seq}`, permissions: ["roles:manage", "customers:read"] })
      .expect(201);
    const m = await customer();
    await a.agent
      .put(`/api/v1/admin/users/${m.id}/roles`)
      .send({ roleIds: [mgrRole.body.id] })
      .expect(200);
    await m.agent.post("/api/v1/auth/login").send({ email: m.email, password: PASSWORD }).expect(200); // role change ended the session
    const esc = await m.agent
      .put(`/api/v1/admin/users/${c.id}/roles`)
      .send({ roleIds: [id("admin")] })
      .expect(403);
    expect(esc.body.code).toBe("FORBIDDEN");
    await m.agent
      .post("/api/v1/admin/roles")
      .send({ name: `sneaky${seq}`, permissions: ["*"] })
      .expect(403);

    // Last active admin cannot lose the role. Actor: a user with a custom "*" role (not named admin).
    const superRole = await a.agent
      .post("/api/v1/admin/roles")
      .send({ name: `super${seq}`, permissions: ["*"] })
      .expect(201);
    const su = await customer();
    await a.agent
      .put(`/api/v1/admin/users/${su.id}/roles`)
      .send({ roleIds: [superRole.body.id] })
      .expect(200);
    await t.prisma.user.updateMany({
      where: { id: { not: a.id }, roles: { some: { role: { name: "admin" } } } },
      data: { status: "SUSPENDED" },
    });
    await su.agent.post("/api/v1/auth/login").send({ email: su.email, password: PASSWORD }).expect(200);
    const last = await su.agent
      .put(`/api/v1/admin/users/${a.id}/roles`)
      .send({ roleIds: [id("customer")] })
      .expect(409);
    expect(last.body.code).toBe("LAST_ADMIN");
    await t.prisma.user.updateMany({ where: { status: "SUSPENDED" }, data: { status: "ACTIVE" } });
  });
});

describe("create-admin CLI", () => {
  it("promotes an existing user and resets the password only when asked", async () => {
    const c = await customer();
    const r1 = await createAdmin(t.prisma, { email: c.email, fullName: "x", password: ADMIN_PASSWORD, resetPassword: false });
    expect(r1).toEqual({ userId: c.id, created: false });
    await t.agent().post("/api/v1/auth/login").send({ email: c.email, password: PASSWORD }).expect(200);
    await createAdmin(t.prisma, { email: c.email, fullName: "x", password: ADMIN_PASSWORD, resetPassword: true });
    await c.agent.get("/api/v1/auth/me").expect(401);
    const login = await t.agent().post("/api/v1/auth/login").send({ email: c.email, password: ADMIN_PASSWORD }).expect(200);
    expect(login.body.roles).toContain("admin");
    expect(login.body.permissions).toContain("*");
  });
});
