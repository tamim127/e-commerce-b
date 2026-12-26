/**
 * QA (Agent 09): deny-by-default on every route from the OpenAPI document, admin isolation for customers,
 * and the permission matrix per seeded staff role.
 */
import {
  PREFIX,
  ROLES,
  client,
  expectErrorShape,
  qaClose,
  raw,
  registerCustomer,
  staffAgent,
  staffCredentials,
  withRetryOn429,
} from "./qa-client";
import { ADMIN_READS, fillParams, isPublic, normalise, roleHas, routesFromOpenApi, type Route } from "./routes";

let routes: Route[] = [];

beforeAll(async () => {
  const r = await raw();
  const res = await r.get("/api/docs-json");
  expect(res.status).toBe(200);
  routes = routesFromOpenApi(res.body);
});
afterAll(() => qaClose());

describe("QA-AUTHZ deny by default", () => {
  it("QA-AUTHZ-000 OpenAPI document lists routes and every contract module is present", () => {
    expect(routes.length).toBeGreaterThan(0);
    const paths = new Set(routes.map((r) => normalise(r.path)));
    for (const expected of [
      "/auth/login",
      "/products",
      "/cart",
      "/orders",
      "/contact",
      "/admin/orders",
      "/admin/products",
      "/admin/dashboard/overview",
    ]) {
      expect({ path: expected, present: paths.has(expected) }).toEqual({ path: expected, present: true });
    }
  });

  it("QA-AUTHZ-001 every non-public route returns 401 UNAUTHENTICATED without a session", async () => {
    const r = await raw();
    const failures: string[] = [];
    for (const route of routes.filter((x) => !isPublic(x))) {
      const url = fillParams(route.path.startsWith(PREFIX) || route.path.startsWith("/health") ? route.path : `${PREFIX}${route.path}`);
      const res = await withRetryOn429(async () => r[route.method](url).send({}));
      if (res.status !== 401) failures.push(`${route.method.toUpperCase()} ${route.path} -> ${res.status}`);
      else expectErrorShape(res.body, "UNAUTHENTICATED");
    }
    expect(failures).toEqual([]);
  });

  it("QA-AUTHZ-002 a customer session gets 403 FORBIDDEN on every /admin route", async () => {
    const agent = await client();
    await registerCustomer(agent, "authz");
    const failures: string[] = [];
    for (const route of routes.filter((x) => normalise(x.path).startsWith("/admin"))) {
      const res = await withRetryOn429(async () =>
        agent[route.method](fillParams(route.path.startsWith(PREFIX) ? route.path : `${PREFIX}${route.path}`)).send({}),
      );
      if (res.status !== 403) failures.push(`${route.method.toUpperCase()} ${route.path} -> ${res.status}`);
      else expectErrorShape(res.body, "FORBIDDEN");
    }
    expect(failures).toEqual([]);
  });

  it("QA-AUTHZ-003 a forged / random session cookie is rejected", async () => {
    const r = await raw();
    const res = await r.get(`${PREFIX}/auth/me`).set("Cookie", "kb_session=forged-0000000000000000000000000000");
    expect(res.status).toBe(401);
  });
});

describe("QA-AUTHZ permission matrix (seeded staff roles)", () => {
  for (const role of ROLES) {
    // Reported as SKIPPED (not passed) when no staff credentials are configured.
    const run = staffCredentials(role).password ? it : it.skip;
    run(`QA-AUTHZ-1${ROLES.indexOf(role)} role ${role}`, async () => {
      const agent = (await staffAgent(role))!;
      const me = await agent.get(`${PREFIX}/auth/me`);
      expect(me.status).toBe(200);
      expect(me.body.roles).toContain(role);
      const failures: string[] = [];
      for (const { path, perm } of ADMIN_READS) {
        const res = await agent.get(`${PREFIX}${path}`);
        const allowed = roleHas(role, perm);
        if (allowed && (res.status === 401 || res.status === 403))
          failures.push(`${role} ${path} (${perm}) expected allowed, got ${res.status}`);
        if (!allowed && res.status !== 403) failures.push(`${role} ${path} (${perm}) expected 403, got ${res.status}`);
      }
      expect(failures).toEqual([]);
    });
  }
});
