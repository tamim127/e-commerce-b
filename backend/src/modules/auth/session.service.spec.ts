import { loadAuthConfig } from "./auth.config";
import { hashToken } from "./crypto.util";
import { flattenRoles, isSessionLive, nextExpiry, SessionService } from "./session.service";

const DAY = 86_400_000;

describe("session expiry helpers", () => {
  const now = new Date("2026-12-23T00:00:00Z");
  it("slides by the idle window, capped at the absolute expiry", () => {
    expect(nextExpiry(now, 30 * DAY, new Date(now.getTime() + 90 * DAY)).getTime()).toBe(now.getTime() + 30 * DAY);
    expect(nextExpiry(now, 30 * DAY, new Date(now.getTime() + 5 * DAY)).getTime()).toBe(now.getTime() + 5 * DAY);
  });
  it("live only when not revoked and before both expiries", () => {
    const later = new Date(now.getTime() + DAY);
    const earlier = new Date(now.getTime() - 1);
    expect(isSessionLive({ revokedAt: null, expiresAt: later, absoluteExpiresAt: later }, now)).toBe(true);
    expect(isSessionLive({ revokedAt: earlier, expiresAt: later, absoluteExpiresAt: later }, now)).toBe(false);
    expect(isSessionLive({ revokedAt: null, expiresAt: earlier, absoluteExpiresAt: later }, now)).toBe(false);
    expect(isSessionLive({ revokedAt: null, expiresAt: later, absoluteExpiresAt: earlier }, now)).toBe(false);
  });
  it("flattens roles and de-duplicates permissions", () => {
    expect(
      flattenRoles([
        { role: { name: "support", permissions: [{ permission: { key: "orders:read" } }, { permission: { key: "customers:read" } }] } },
        { role: { name: "order_manager", permissions: [{ permission: { key: "orders:read" } }] } },
      ]),
    ).toEqual({ roles: ["order_manager", "support"], permissions: ["customers:read", "orders:read"] });
  });
});

describe("SessionService", () => {
  const config = loadAuthConfig({});
  const token = "a".repeat(43);
  const now = new Date("2026-12-23T12:00:00Z");
  function make(session: unknown, staffRoleCount = 0) {
    const prisma = {
      userRole: { count: jest.fn().mockResolvedValue(staffRoleCount) },
      session: {
        findUnique: jest.fn().mockResolvedValue(session),
        update: jest.fn().mockResolvedValue({}),
        create: jest.fn().mockResolvedValue({ id: "s-new" }),
      },
    };
    return { prisma, svc: new SessionService(prisma as never, config) };
  }
  const user = (over: object = {}) => ({
    id: "u1",
    email: "u@example.test",
    fullName: "U",
    status: "ACTIVE",
    deletedAt: null,
    roles: [{ role: { name: "admin", permissions: [{ permission: { key: "*" } }] } }],
    ...over,
  });
  const session = (over: object = {}) => ({
    id: "s1",
    revokedAt: null,
    createdAt: new Date(now.getTime() - 3_600_000),
    lastSeenAt: new Date(now.getTime() - 10 * 60_000),
    expiresAt: new Date(now.getTime() + DAY),
    absoluteExpiresAt: new Date(now.getTime() + 60 * DAY),
    user: user(),
    ...over,
  });

  it("looks up by SHA-256 hash and returns the AuthenticatedUser", async () => {
    const { prisma, svc } = make(session());
    await expect(svc.resolve(token, now)).resolves.toEqual({
      id: "u1",
      email: "u@example.test",
      fullName: "U",
      roles: ["admin"],
      permissions: ["*"],
      sessionId: "s1",
    });
    expect(prisma.session.findUnique.mock.calls[0][0].where).toEqual({ tokenHash: hashToken(token) });
  });
  const customer = () => user({ roles: [{ role: { name: "customer", permissions: [] } }] });
  it("slides a CUSTOMER session by 30 days when last seen over a minute ago", async () => {
    const { prisma, svc } = make(session({ user: customer() }));
    await svc.resolve(token, now);
    expect(prisma.session.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: { lastSeenAt: now, expiresAt: new Date(now.getTime() + 30 * DAY) },
    });
  });
  it("slides a STAFF/admin session by only 8 hours (H4)", async () => {
    const { prisma, svc } = make(session());
    await svc.resolve(token, now);
    expect(prisma.session.update).toHaveBeenCalledWith({
      where: { id: "s1" },
      data: { lastSeenAt: now, expiresAt: new Date(now.getTime() + 8 * 3_600_000) },
    });
  });
  it("expires a staff session after 8 h idle or 7 d absolute, even if the row says otherwise (legacy 30/90 d sessions)", async () => {
    const idle = make(session({ lastSeenAt: new Date(now.getTime() - 9 * 3_600_000) }));
    await expect(idle.svc.resolve(token, now)).resolves.toBeNull();
    const old = make(session({ createdAt: new Date(now.getTime() - 8 * DAY), lastSeenAt: new Date(now.getTime() - 60_000) }));
    await expect(old.svc.resolve(token, now)).resolves.toBeNull();
    // the same ages are fine for a customer
    const cust = make(
      session({ user: customer(), createdAt: new Date(now.getTime() - 20 * DAY), lastSeenAt: new Date(now.getTime() - 9 * 3_600_000) }),
    );
    await expect(cust.svc.resolve(token, now)).resolves.toMatchObject({ id: "u1" });
  });
  it("does not write when recently seen", async () => {
    const { prisma, svc } = make(session({ lastSeenAt: new Date(now.getTime() - 1000) }));
    await svc.resolve(token, now);
    expect(prisma.session.update).not.toHaveBeenCalled();
  });
  it.each([
    ["unknown token", null],
    ["revoked", session({ revokedAt: new Date(now.getTime() - 1) })],
    ["idle-expired", session({ expiresAt: new Date(now.getTime() - 1) })],
    ["absolute-expired", session({ absoluteExpiresAt: new Date(now.getTime() - 1) })],
    ["suspended user", session({ user: user({ status: "SUSPENDED" }) })],
    ["disabled user", session({ user: user({ status: "DISABLED" }) })],
    ["deleted user", session({ user: user({ deletedAt: new Date() }) })],
  ])("returns null for %s", async (_name, row) => {
    const { svc } = make(row);
    await expect(svc.resolve(token, now)).resolves.toBeNull();
  });
  it("does not query the DB for implausible tokens", async () => {
    const { prisma, svc } = make(session());
    await expect(svc.resolve("x", now)).resolves.toBeNull();
    expect(prisma.session.findUnique).not.toHaveBeenCalled();
  });
  it("create gives staff 8 h idle / 7 d absolute", async () => {
    const { prisma, svc } = make(null, 1);
    const res = { cookie: jest.fn() };
    await svc.create("u1", { ip: "127.0.0.1", headers: {} } as never, res as never, now);
    const data = prisma.session.create.mock.calls[0][0].data;
    expect(data.absoluteExpiresAt.getTime() - now.getTime()).toBe(7 * DAY);
    expect(data.expiresAt.getTime() - now.getTime()).toBe(8 * 3_600_000);
    expect(res.cookie.mock.calls[0][2].maxAge).toBe(7 * DAY);
    expect(prisma.userRole.count.mock.calls[0][0].where).toEqual({ userId: "u1", role: { name: { not: "customer" } } });
  });
  it("staff limits are configuration values", () => {
    const c = loadAuthConfig({ STAFF_SESSION_IDLE_HOURS: "2", STAFF_SESSION_ABSOLUTE_DAYS: "1" });
    expect(c.staffSessionIdleMs).toBe(2 * 3_600_000);
    expect(c.staffSessionAbsoluteMs).toBe(DAY);
    expect(loadAuthConfig({}).staffSessionIdleMs).toBe(8 * 3_600_000);
    expect(loadAuthConfig({}).staffSessionAbsoluteMs).toBe(7 * DAY);
  });
  it("create stores only the hash and sets an httpOnly cookie", async () => {
    const { prisma, svc } = make(null);
    const res = { cookie: jest.fn() };
    const id = await svc.create("u1", { ip: "127.0.0.1", headers: { "user-agent": "jest" } } as never, res as never, now);
    expect(id).toBe("s-new");
    const data = prisma.session.create.mock.calls[0][0].data;
    const [name, value, opts] = res.cookie.mock.calls[0];
    expect(name).toBe("kb_session");
    expect(data.tokenHash).toBe(hashToken(value));
    expect(JSON.stringify(data)).not.toContain(value);
    expect(opts).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", secure: false });
    expect(data.absoluteExpiresAt.getTime() - now.getTime()).toBe(90 * DAY);
    expect(data.expiresAt.getTime() - now.getTime()).toBe(30 * DAY);
  });
});
