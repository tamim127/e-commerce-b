/**
 * Redis integration (D11, Agent 01). Uses REDIS_TEST_URL (default redis://127.0.0.1:6379/15) and FLUSHDB on
 * that database only. Never point REDIS_TEST_URL at a database that holds anything you need.
 */
import { Controller, Get, Module } from "@nestjs/common";
import Redis from "ioredis";
import { Public } from "../src/common/contracts";
import { RedisService } from "../src/common/redis/redis.service";
import { ResilientThrottlerStorage } from "../src/common/redis/throttler-storage";
import { createTestApp, type TestApp } from "./helpers";

@Public()
@Controller("__redis-probe")
class ProbeController {
  @Get()
  get() {
    return { ok: true };
  }
}
@Module({ controllers: [ProbeController] })
class ProbeModule {}
const PROBE = "/api/v1/__redis-probe";

const REDIS_TEST_URL = process.env.REDIS_TEST_URL ?? "redis://127.0.0.1:6379/15";

describe("Redis (e2e)", () => {
  let raw: Redis;

  beforeAll(async () => {
    if (!/\/15$/.test(REDIS_TEST_URL) && process.env.REDIS_TEST_ALLOW_FLUSH !== "1") {
      throw new Error("REDIS_TEST_URL must use database 15 (this suite runs FLUSHDB), or set REDIS_TEST_ALLOW_FLUSH=1");
    }
    raw = new Redis(REDIS_TEST_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
    await raw.connect();
    await raw.flushdb();
  });
  afterAll(async () => {
    await raw?.flushdb();
    await raw?.quit();
  });

  describe("configured and reachable", () => {
    let t: TestApp;
    beforeAll(async () => {
      t = await createTestApp({
        imports: [ProbeModule],
        env: { REDIS_URL: REDIS_TEST_URL, THROTTLE_GLOBAL_LIMIT: "3", THROTTLE_GLOBAL_TTL_MS: "60000" },
      });
    });
    afterAll(async () => {
      await t?.close();
    });

    it("RedisService exposes a connected client", async () => {
      const redis = t.app.get(RedisService);
      expect(redis.enabled).toBe(true);
      expect(await redis.client?.ping()).toBe("PONG");
    });

    it("/health/ready reports database and redis up", async () => {
      const res = await t.http().get("/health/ready").expect(200);
      expect(res.body.checks.redis).toMatchObject({ status: "up" });
      expect(res.body.checks.database).toMatchObject({ status: "up" });
    });

    it("throttler counters live in Redis under the per-app prefix and limit across requests", async () => {
      expect(t.app.get(ResilientThrottlerStorage).backend).toBe("redis");
      const statuses: number[] = [];
      for (let i = 0; i < 4; i++) statuses.push((await t.http().get(PROBE)).status);
      expect(statuses).toEqual([200, 200, 200, 429]);
      const keys = await raw.keys(`*${process.env.THROTTLE_KEY_PREFIX}*`); // storage wraps keys as {key}:name:hits
      expect(keys.length).toBeGreaterThan(0);
      const limited = await t.http().get(PROBE);
      expect(limited.body.code).toBe("RATE_LIMITED");
      expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    });

    it("a second app instance with the same prefix shares the counters (multi-instance)", async () => {
      const t2 = await createTestApp({
        imports: [ProbeModule],
        env: { REDIS_URL: REDIS_TEST_URL, THROTTLE_GLOBAL_LIMIT: "3", THROTTLE_KEY_PREFIX: process.env.THROTTLE_KEY_PREFIX ?? "" },
      });
      try {
        // createTestApp assigns a random prefix, then applies env overrides: the explicit prefix wins.
        // The connection is opened in the background at boot; until it is `ready` limits are counted in memory
        // (requests never wait for a connecting/down Redis), so wait for it like a warmed-up instance.
        const redis = t2.app.get(RedisService);
        for (let i = 0; i < 100 && redis.client?.status !== "ready"; i++) await new Promise((r) => setTimeout(r, 50));
        expect(redis.client?.status).toBe("ready");
        const res = await t2.http().get(PROBE);
        expect(res.status).toBe(429);
      } finally {
        await t2.close();
      }
    });
  });

  describe("configured but unreachable", () => {
    let t: TestApp;
    beforeAll(async () => {
      t = await createTestApp({ imports: [ProbeModule], env: { REDIS_URL: "redis://127.0.0.1:6390/15", THROTTLE_GLOBAL_LIMIT: "1000" } });
    });
    afterAll(async () => {
      await t?.close();
    });

    it("readiness fails with NOT_READY and redis down (no error text leaked)", async () => {
      const res = await t.http().get("/health/ready").expect(503);
      expect(res.body.code).toBe("NOT_READY");
      expect(res.body.details.checks).toEqual({ database: expect.objectContaining({ status: "up" }), redis: { status: "down" } });
    });

    it("requests are still served (throttler falls back to memory)", async () => {
      await t.http().get("/health").expect(200);
      await t.http().get(PROBE).expect(200);
    });

    it("a dead Redis adds no per-request wait: 40 requests finish in well under one old command timeout each", async () => {
      const started = Date.now();
      for (let i = 0; i < 40; i++) await t.http().get(PROBE).expect(200);
      // before the breaker/readiness gate each request could wait for the 1 s Redis command timeout
      expect(Date.now() - started).toBeLessThan(4000);
      expect(t.app.get(RedisService).usable()).toBeNull();
    });
  });

  describe("not configured", () => {
    let t: TestApp;
    beforeAll(async () => {
      t = await createTestApp({ env: { REDIS_URL: "" } });
    });
    afterAll(async () => {
      await t?.close();
    });

    it("readiness reports redis disabled and stays ready", async () => {
      const res = await t.http().get("/health/ready").expect(200);
      expect(res.body.checks.redis).toEqual({ status: "disabled" });
      expect(t.app.get(RedisService).client).toBeNull();
    });
  });
});
