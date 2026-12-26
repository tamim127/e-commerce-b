import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { RequestMethod, type ExecutionContext } from "@nestjs/common";
import { METHOD_METADATA, PATH_METADATA } from "@nestjs/common/constants";
import { Reflector } from "@nestjs/core";
import { CROSS_SITE_CALLBACK_KEY, CrossSiteCallback, IS_PUBLIC_KEY, Public } from "@/common/contracts";
import { loadAuthConfig } from "./auth.config";
import { AuthGuard } from "./auth.guard";
import type { SessionService } from "./session.service";

/** The only route allowed to carry @CrossSiteCallback() (DECISION_LOG, TL decision on A05's request). */
const ALLOWED = ["POST /payments/sslcommerz/return/:outcome"];

class Fixture {
  @Public()
  @CrossSiteCallback()
  publicCallback(): void {}

  @CrossSiteCallback()
  callbackWithoutPublic(): void {}

  @Public()
  plainPublic(): void {}
}

function ctx(handler: () => void, req: Record<string, unknown>): ExecutionContext {
  const request = { method: "POST", headers: {}, ...req };
  return {
    getType: () => "http",
    getHandler: () => handler,
    getClass: () => Fixture,
    switchToHttp: () => ({ getRequest: () => request, getResponse: () => ({}) }),
  } as unknown as ExecutionContext;
}

describe("@CrossSiteCallback guard behaviour", () => {
  const TOKEN = "t".repeat(43);
  const sessions = { resolve: jest.fn() } as unknown as SessionService & { resolve: jest.Mock };
  const guard = new AuthGuard(new Reflector(), sessions, loadAuthConfig({ WEB_ORIGIN: "http://localhost:3000" }));
  const p = Fixture.prototype;
  const status = (pr: Promise<boolean>) =>
    pr.then(
      (v) => v,
      (e: { getStatus(): number }) => e.getStatus(),
    );

  beforeEach(() => sessions.resolve.mockReset());

  it("with @Public: skips the Origin check and never reads the session cookie", async () => {
    const req = { headers: { origin: "https://sandbox.sslcommerz.com", cookie: `kb_session=${TOKEN}` }, cookies: { kb_session: TOKEN } };
    expect(await status(guard.canActivate(ctx(p.publicCallback, req)))).toBe(true);
    expect(sessions.resolve).not.toHaveBeenCalled();
    expect((req as { user?: unknown }).user).toBeUndefined();
  });

  it("without @Public it is ignored: the route is still origin-checked (and still needs a session)", async () => {
    expect(await status(guard.canActivate(ctx(p.callbackWithoutPublic, { headers: { origin: "https://sandbox.sslcommerz.com" } })))).toBe(
      403,
    );
    expect(await status(guard.canActivate(ctx(p.callbackWithoutPublic, { headers: { origin: "http://localhost:3000" } })))).toBe(401);
  });

  it("a plain @Public route is still origin-checked", async () => {
    expect(await status(guard.canActivate(ctx(p.plainPublic, { headers: { origin: "https://sandbox.sslcommerz.com" } })))).toBe(403);
  });
});

function controllerFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return name === "generated" ? [] : controllerFiles(full);
    return name.endsWith(".controller.ts") ? [full] : [];
  });
}

const joinPath = (...parts: Array<string | string[] | undefined>) =>
  "/" +
  parts
    .map((x) => (Array.isArray(x) ? x[0] : x) ?? "")
    .join("/")
    .split("/")
    .filter(Boolean)
    .join("/");

describe("@CrossSiteCallback usage across the API", () => {
  it(`is applied to exactly ${ALLOWED.join(", ")} and always together with @Public`, () => {
    const found: Array<{ route: string; isPublic: boolean }> = [];
    for (const file of controllerFiles(join(__dirname, "..", ".."))) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require(file) as Record<string, unknown>;
      for (const exported of Object.values(mod)) {
        if (typeof exported !== "function" || Reflect.getMetadata(PATH_METADATA, exported) === undefined) continue;
        const ctrl = exported as new (...args: unknown[]) => unknown;
        const base = Reflect.getMetadata(PATH_METADATA, ctrl) as string | string[];
        const classCross = Reflect.getMetadata(CROSS_SITE_CALLBACK_KEY, ctrl) === true;
        const classPublic = Reflect.getMetadata(IS_PUBLIC_KEY, ctrl) === true;
        for (const name of Object.getOwnPropertyNames(ctrl.prototype)) {
          if (name === "constructor") continue;
          const handler = (ctrl.prototype as Record<string, unknown>)[name];
          if (typeof handler !== "function") continue;
          const path = Reflect.getMetadata(PATH_METADATA, handler) as string | string[] | undefined;
          if (path === undefined) continue;
          if (!classCross && Reflect.getMetadata(CROSS_SITE_CALLBACK_KEY, handler) !== true) continue;
          const method = RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod];
          found.push({
            route: `${method} ${joinPath(base, path)}`,
            isPublic: classPublic || Reflect.getMetadata(IS_PUBLIC_KEY, handler) === true,
          });
        }
      }
    }
    expect(found.map((f) => f.route).sort()).toEqual(ALLOWED);
    expect(found.every((f) => f.isPublic)).toBe(true);
  });
});
