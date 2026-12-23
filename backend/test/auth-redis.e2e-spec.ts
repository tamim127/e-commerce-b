/**
 * A03: auth rate limiter backed by Redis (D11). Needs a local Redis (Docker `kb-redis`).
 * Uses Redis logical DB 14 only and FLUSHDBs only that DB.
 *   DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_a03 npx jest --config test/jest-e2e.config.cjs --runInBand test/auth-redis.e2e-spec.ts
 */
import Redis from "ioredis";
import { createTestApp, truncateAll, type TestApp } from "./helpers";
import { RedisService } from "../src/common/redis/redis.service";
import { AUTH_RATE_LIMIT_STORE, type RateLimitStore } from "../src/modules/auth/rate-limiter";

const REDIS_URL = process.env.A03_TEST_REDIS_URL ?? "redis://127.0.0.1:6379/14";
const KEEP = ["roles", "permissions", "role_permissions", "shipping_methods", "shipping_rate_rules", "tax_rates", "business_settings"];

let a: TestApp;
let b: TestApp;
let redis: Redis;

async function waitReady(app: TestApp): Promise<void> {
  const svc = app.app.get(RedisService);
  for (let i = 0; i < 50 && svc.client?.status !== "ready"; i++) await new Promise((r) => setTimeout(r, 100));
  expect(svc.client?.status).toBe("ready");
}

beforeAll(async () => {
  // Safety: never FLUSHDB anything but the dedicated test DB 14.
  if (!/\/14$/.test(REDIS_URL)) throw new Error(`refusing to run: ${REDIS_URL} is not Redis DB 14`);
  redis = new Redis(REDIS_URL, { lazyConnect: true, maxRetriesPerRequest: 1 });
  await redis.connect();
  await redis.flushdb(); // DB 14 only
  const env = {
    REDIS_URL,
    THROTTLE_ENABLED: "true",
    THROTTLE_GLOBAL_LIMIT: "10000",
    THROTTLE_AUTH_LIMIT: "5",
    THROTTLE_AUTH_TTL_MS: "60000",
  };
  a = await createTestApp({ env });
  b = await createTestApp({ env });
  await truncateAll(a.prisma, { except: KEEP });
  await waitReady(a);
  await waitReady(b);
});

afterAll(async () => {
  await a?.close();
  await b?.close();
  if (redis) {
    await redis.flushdb();
    await redis.quit();
  }
});

it("uses the Redis store", () => {
  expect(a.app.get<RateLimitStore>(AUTH_RATE_LIMIT_STORE).kind).toBe("redis");
});

it("shares the IP+email login counter across two API instances and stores hashed, expiring keys", async () => {
  const email = `redis-${Date.now()}@example.test`;
  for (let i = 0; i < 3; i++) await a.agent().post("/api/v1/auth/login").send({ email, password: "wrong999" }).expect(401);
  for (let i = 0; i < 2; i++) await b.agent().post("/api/v1/auth/login").send({ email, password: "wrong999" }).expect(401);
  const blocked = await b.agent().post("/api/v1/auth/login").send({ email, password: "wrong999" }).expect(429);
  expect(blocked.body.code).toBe("RATE_LIMITED");
  expect(Number(blocked.headers["retry-after"])).toBeGreaterThan(0);
  await a.agent().post("/api/v1/auth/login").send({ email, password: "wrong999" }).expect(429);

  const keys = await redis.keys("kb:rl:auth:login:*");
  expect(keys).toHaveLength(1);
  expect(keys[0]).toMatch(/^kb:rl:auth:login:[0-9a-f]{64}$/);
  expect(keys[0]).not.toContain(email);
  expect(Number(await redis.get(keys[0]))).toBe(7);
  const ttl = await redis.pttl(keys[0]);
  expect(ttl).toBeGreaterThan(0);
  expect(ttl).toBeLessThanOrEqual(60_000);

  // A different email from the same IP is not affected.
  await a
    .agent()
    .post("/api/v1/auth/login")
    .send({ email: `other-${email}`, password: "wrong999" })
    .expect(401);
});

it("expires the window (short TTL key set directly) and resets", async () => {
  const store = a.app.get<RateLimitStore>(AUTH_RATE_LIMIT_STORE);
  const r1 = await store.hit("kb:rl:auth:test:ttl", 300);
  expect(r1).toMatchObject({ count: 1 });
  await new Promise((r) => setTimeout(r, 400));
  await expect(store.hit("kb:rl:auth:test:ttl", 300)).resolves.toMatchObject({ count: 1 });
  await store.reset("kb:rl:auth:test:ttl");
  expect(await redis.exists("kb:rl:auth:test:ttl")).toBe(0);
});
