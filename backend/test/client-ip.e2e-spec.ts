import { randomBytes } from "node:crypto";
import { Controller, Get, Module, Req } from "@nestjs/common";
import type { Request } from "express";
import { Public } from "../src/common/contracts";
import { clientIp } from "../src/common/client-ip";
import { createTestApp, type TestApp } from "./helpers";

/** FS-101 / DECISION_LOG D14: client IP and rate-limit buckets behind TLS proxy -> Next -> API. */
@Public()
@Controller("__ip")
class IpProbeController {
  @Get()
  ip(@Req() req: Request) {
    return { ip: clientIp(req) };
  }
}
@Module({ controllers: [IpProbeController] })
class IpProbeModule {}

const LIMIT = "3";

describe("Client IP (e2e, FS-101)", () => {
  describe("TRUST_PROXY=1 (production topology)", () => {
    let t: TestApp;
    beforeAll(async () => {
      t = await createTestApp({
        imports: [IpProbeModule],
        env: { TRUST_PROXY: "1", THROTTLE_ENABLED: "true", THROTTLE_GLOBAL_LIMIT: LIMIT, THROTTLE_GLOBAL_TTL_MS: "60000" },
      });
    });
    afterAll(() => t.close());

    it("uses the right-most X-Forwarded-For entry (the one the TLS proxy appended), not a forged left entry", async () => {
      const res = await t.http().get("/api/v1/__ip").set("X-Forwarded-For", "6.6.6.6, 203.0.113.7").expect(200);
      expect(res.body.ip).toBe("203.0.113.7");
    });

    it("gives each client its own rate-limit bucket", async () => {
      for (let i = 0; i < Number(LIMIT); i++) {
        await t.http().get("/api/v1/__ip").set("X-Forwarded-For", "198.51.100.1").expect(200);
      }
      await t.http().get("/api/v1/__ip").set("X-Forwarded-For", "198.51.100.1").expect(429);
      await t.http().get("/api/v1/__ip").set("X-Forwarded-For", "198.51.100.2").expect(200);
      // A forged left entry does not escape the bucket of the address the proxy appended.
      await t.http().get("/api/v1/__ip").set("X-Forwarded-For", "9.9.9.9, 198.51.100.1").expect(429);
    });
  });

  describe("TRUST_PROXY=false (default)", () => {
    let t: TestApp;
    beforeAll(async () => {
      t = await createTestApp({ imports: [IpProbeModule], env: { TRUST_PROXY: "false", THROTTLE_GLOBAL_LIMIT: "10000" } });
    });
    afterAll(() => t.close());

    it("ignores X-Forwarded-For and uses the socket address", async () => {
      const res = await t.http().get("/api/v1/__ip").set("X-Forwarded-For", "203.0.113.7").expect(200);
      expect(res.body.ip).not.toBe("203.0.113.7");
      expect(res.body.ip).toMatch(/^(127\.0\.0\.1|::1)$/);
    });
  });
});

describe("Internal caller bucket (e2e, FS-101 follow-up, D15)", () => {
  const secret = randomBytes(32).toString("hex");
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp({
      imports: [IpProbeModule],
      env: {
        TRUST_PROXY: "1",
        THROTTLE_ENABLED: "true",
        THROTTLE_GLOBAL_LIMIT: "3",
        THROTTLE_GLOBAL_TTL_MS: "60000",
        THROTTLE_INTERNAL_LIMIT: "5",
        INTERNAL_API_SECRET: secret,
      },
    });
  });
  afterAll(() => t.close());

  const get = (path: string, h: Record<string, string> = {}) => {
    let r = t.http().get(path);
    for (const [k, v] of Object.entries(h)) r = r.set(k, v);
    return r;
  };

  it("counts catalogue GETs with the secret and no XFF in the internal bucket (above the per-IP limit)", async () => {
    for (let i = 0; i < 5; i++) await get("/api/v1/products", { "X-Internal-Caller": secret }).expect(200);
    await get("/api/v1/products", { "X-Internal-Caller": secret }).expect(429);
  });

  it("ignores the secret when the request carries X-Forwarded-For (browser/rewrite path): per-client limit", async () => {
    const h = { "X-Internal-Caller": secret, "X-Forwarded-For": "198.51.100.9" };
    for (let i = 0; i < 3; i++) await get("/api/v1/categories", h).expect(200);
    await get("/api/v1/categories", h).expect(429);
  });

  it("ignores a wrong secret", async () => {
    const h = { "X-Internal-Caller": `${secret.slice(0, -1)}x` };
    for (let i = 0; i < 3; i++) await get("/api/v1/brands", h).expect(200);
    await get("/api/v1/brands", h).expect(429);
  });

  it("ignores the secret on routes outside the catalogue allowlist", async () => {
    const h = { "X-Internal-Caller": secret };
    for (let i = 0; i < 3; i++) await get("/api/v1/__ip", h).expect(200);
    await get("/api/v1/__ip", h).expect(429);
  });
});
