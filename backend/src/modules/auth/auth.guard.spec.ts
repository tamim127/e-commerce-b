import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { IS_PUBLIC_KEY, OPTIONAL_AUTH_KEY, PERMISSIONS_KEY, type AuthenticatedUser } from "@/common/contracts";
import { loadAuthConfig } from "./auth.config";
import { AuthGuard, decideAccess } from "./auth.guard";
import type { SessionService } from "./session.service";

const customer: AuthenticatedUser = {
  id: "u1",
  email: "c@example.test",
  fullName: "C",
  roles: ["customer"],
  permissions: [],
  sessionId: "s1",
};
const support: AuthenticatedUser = { ...customer, id: "u2", roles: ["support"], permissions: ["orders:read", "customers:read"] };
const admin: AuthenticatedUser = { ...customer, id: "u3", roles: ["admin"], permissions: ["*"] };

describe("decideAccess", () => {
  const d = (o: Partial<Parameters<typeof decideAccess>[0]>) =>
    decideAccess({ isPublic: false, optional: false, required: [], user: undefined, ...o });
  it("default deny without a session", () => expect(d({})).toBe("unauthenticated"));
  it("public routes allow anyone", () => expect(d({ isPublic: true })).toBe("allow"));
  it("optional auth allows guests and users", () => {
    expect(d({ optional: true })).toBe("allow");
    expect(d({ optional: true, user: customer })).toBe("allow");
  });
  it("any session passes routes without permissions", () => expect(d({ user: customer })).toBe("allow"));
  it("permissions: 403 when missing, allow when held, * grants all", () => {
    expect(d({ user: customer, required: ["orders:read"] })).toBe("forbidden");
    expect(d({ user: support, required: ["orders:read"] })).toBe("allow");
    expect(d({ user: support, required: ["orders:read", "orders:write"] })).toBe("forbidden");
    expect(d({ user: admin, required: ["roles:manage", "settings:write"] })).toBe("allow");
  });
  it("permission routes still need a session even with optional", () =>
    expect(d({ optional: true, required: ["orders:read"] })).toBe("unauthenticated"));
});

describe("AuthGuard", () => {
  const TOKEN = "t".repeat(43);
  function setup(meta: { isPublic?: boolean; optional?: boolean; required?: string[] }, resolved: AuthenticatedUser | null) {
    const reflector = new Reflector();
    jest.spyOn(reflector, "getAllAndOverride").mockImplementation((key: unknown) => {
      if (key === IS_PUBLIC_KEY) return meta.isPublic;
      if (key === OPTIONAL_AUTH_KEY) return meta.optional;
      if (key === PERMISSIONS_KEY) return meta.required;
      return undefined;
    });
    const sessions = { resolve: jest.fn().mockResolvedValue(resolved) } as unknown as SessionService & { resolve: jest.Mock };
    const guard = new AuthGuard(reflector, sessions, loadAuthConfig({ WEB_ORIGIN: "http://localhost:3000" }));
    return { guard, sessions };
  }
  function ctx(req: Record<string, unknown>): ExecutionContext {
    const request = { method: "GET", headers: {}, ...req };
    return {
      getType: () => "http",
      getHandler: () => () => undefined,
      getClass: () => class {},
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
    } as unknown as ExecutionContext;
  }
  async function status(p: Promise<boolean>): Promise<number | boolean> {
    try {
      return await p;
    } catch (err) {
      return (err as { getStatus(): number }).getStatus();
    }
  }

  it("401 without cookie on a protected route", async () => {
    const { guard } = setup({}, null);
    expect(await status(guard.canActivate(ctx({})))).toBe(401);
  });
  it("401 when the cookie does not resolve (expired/revoked/suspended)", async () => {
    const { guard, sessions } = setup({}, null);
    expect(await status(guard.canActivate(ctx({ cookies: { kb_session: TOKEN } })))).toBe(401);
    expect(sessions.resolve).toHaveBeenCalledWith(TOKEN);
  });
  it("sets request.user and allows", async () => {
    const { guard } = setup({}, customer);
    expect(await status(guard.canActivate(ctx({ cookies: { kb_session: TOKEN } })))).toBe(true);
  });
  it("reads the raw Cookie header when cookie-parser is absent", async () => {
    const { guard, sessions } = setup({}, customer);
    expect(await status(guard.canActivate(ctx({ headers: { cookie: `a=1; kb_session=${TOKEN}` } })))).toBe(true);
    expect(sessions.resolve).toHaveBeenCalledWith(TOKEN);
  });
  it("reuses request.user (per-request cache)", async () => {
    const { guard, sessions } = setup({}, customer);
    await guard.canActivate(ctx({ cookies: { kb_session: TOKEN }, user: customer }));
    expect(sessions.resolve).not.toHaveBeenCalled();
  });
  it("403 on missing permission", async () => {
    const { guard } = setup({ required: ["customers:read"] }, customer);
    expect(await status(guard.canActivate(ctx({ cookies: { kb_session: TOKEN } })))).toBe(403);
  });
  it("public routes skip the session lookup", async () => {
    const { guard, sessions } = setup({ isPublic: true }, customer);
    expect(await status(guard.canActivate(ctx({ cookies: { kb_session: TOKEN } })))).toBe(true);
    expect(sessions.resolve).not.toHaveBeenCalled();
  });
  it("optional routes allow guests", async () => {
    const { guard } = setup({ optional: true }, null);
    expect(await status(guard.canActivate(ctx({})))).toBe(true);
  });
  it("CSRF: rejects a cross-site POST even on a public route", async () => {
    const { guard } = setup({ isPublic: true }, null);
    expect(await status(guard.canActivate(ctx({ method: "POST", headers: { origin: "https://evil.test" } })))).toBe(403);
  });
  it("CSRF: rejects a cookie-bearing POST with neither Origin nor Referer", async () => {
    const { guard } = setup({}, customer);
    expect(await status(guard.canActivate(ctx({ method: "POST", cookies: { kb_session: TOKEN } })))).toBe(403);
  });
  it("CSRF: allows a cookie-less POST without Origin (webhooks)", async () => {
    const { guard } = setup({ isPublic: true }, null);
    expect(await status(guard.canActivate(ctx({ method: "POST" })))).toBe(true);
  });
  it("CSRF: allows same-origin POST", async () => {
    const { guard } = setup({}, customer);
    expect(
      await status(
        guard.canActivate(ctx({ method: "POST", headers: { origin: "http://localhost:3000" }, cookies: { kb_session: TOKEN } })),
      ),
    ).toBe(true);
  });
  it("ignores non-http contexts", async () => {
    const { guard } = setup({}, null);
    expect(await guard.canActivate({ getType: () => "rpc" } as unknown as ExecutionContext)).toBe(true);
  });
});
