/**
 * QA (Agent 09): rate limits from API_CONTRACTS.md. Run against a dedicated API instance (it consumes the
 * per-IP contact/newsletter/track budgets for 10 minutes): `QA_RATE_LIMITS=1 npx jest -c test/qa/jest-qa.config.cjs qa-rate-limit`.
 */
import { PREFIX, expectErrorShape, qaClose, raw, uniqueEmail } from "./qa-client";

afterAll(() => qaClose());
// Redis-backed limiters keep counters for up to 10 minutes; start from a clean slate, but only in the QA DB 13.
beforeAll(async () => {
  const url = process.env.REDIS_URL;
  if (process.env.QA_RATE_LIMITS !== "1" || !url) return;
  if (!/\/13$/.test(url)) throw new Error(`QA rate-limit suite only flushes Redis DB 13; got ${url}`);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Redis = require("ioredis") as new (u: string) => { flushdb(): Promise<string>; quit(): Promise<string> };
  const client = new Redis(url);
  await client.flushdb();
  await client.quit();
});

async function hitUntilLimited(send: () => Promise<{ status: number; headers: Record<string, string>; body: unknown }>, max: number) {
  const statuses: number[] = [];
  for (let i = 0; i < max; i++) {
    const res = await send();
    statuses.push(res.status);
    if (res.status === 429) return { statuses, res };
  }
  return { statuses, res: undefined };
}

// Opt-in: consumes shared per-IP budgets, so it would make other suites flaky when run together.
(process.env.QA_RATE_LIMITS === "1" ? describe : describe.skip)("QA-RATE rate limits", () => {
  it("QA-RATE-001 login: 6th attempt for the same email within a minute is 429 with Retry-After", async () => {
    const r = await raw();
    const email = uniqueEmail("rate");
    const { statuses, res } = await hitUntilLimited(
      () => r.post(`${PREFIX}/auth/login`).send({ email, password: "Wrong123456" }) as never,
      8,
    );
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(res?.status).toBe(429);
    expect(statuses.length).toBe(6);
    expectErrorShape(res!.body, "RATE_LIMITED");
    expect(Number(res!.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("QA-RATE-002 password reset requests are limited", async () => {
    const r = await raw();
    const email = uniqueEmail("rate-reset");
    const { res } = await hitUntilLimited(() => r.post(`${PREFIX}/auth/password-reset`).send({ email }) as never, 8);
    expect(res?.status).toBe(429);
  });

  it("QA-RATE-003 contact form: 6th submission within 10 minutes is 429", async () => {
    const r = await raw();
    const body = { name: "কিউএ রেট", email: uniqueEmail("rate-contact"), subject: "other", message: "রেট লিমিট পরীক্ষার জন্য একটি বার্তা।" };
    const { statuses, res } = await hitUntilLimited(() => r.post(`${PREFIX}/contact`).send(body) as never, 8);
    expect(res?.status).toBe(429);
    expect(statuses.length).toBeLessThanOrEqual(6);
  });

  it("QA-RATE-004 track order: 11th attempt within 10 minutes is 429", async () => {
    const r = await raw();
    const { statuses, res } = await hitUntilLimited(
      () => r.post(`${PREFIX}/orders/track`).send({ orderNumber: "KB-QA-000000", phone: "01712345678" }) as never,
      13,
    );
    expect({ limited: res?.status, statuses }).toEqual({ limited: 429, statuses: expect.any(Array) });
    expect(statuses.length).toBe(11);
  });
});
