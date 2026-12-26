/**
 * Agent 09 black-box contract test client.
 *
 * Target (first match wins):
 *   1. QA_API_URL=http://localhost:4109 : a running API (exercises the real bootstrap: helmet, pipes, filters).
 *   2. Agent 01's shared factory `backend/test/helpers` exporting `createTestApp()` (in-process Nest app).
 * QA_WEB_ORIGIN must equal the API's WEB_ORIGIN (default http://localhost:3209) for the Origin check.
 * Staff accounts for the permission matrix: QA_STAFF_PASSWORD + emails from QA_STAFF_<ROLE>_EMAIL, or the
 * defaults documented by the dev seed (`<role>@example.test`).
 */
import * as fs from "node:fs";
import * as path from "node:path";
import request from "supertest";
import type TestAgent from "supertest/lib/agent";

export const WEB_ORIGIN = process.env.QA_WEB_ORIGIN ?? "http://localhost:3209";
export const PREFIX = "/api/v1";

type Target = string | import("http").Server;
let target: Target | undefined;
let closeApp: (() => Promise<void>) | undefined;
let qaEnvOverrides: Record<string, string> = {};

/** Env for the in-process app of the current test file (call before the first request). */
export function setQaEnv(env: Record<string, string>) {
  qaEnvOverrides = env;
}

export async function qaTarget(): Promise<Target> {
  if (target) return target;
  if (process.env.QA_API_URL) {
    target = process.env.QA_API_URL.replace(/\/$/, "");
    return target;
  }
  const helpers = path.join(__dirname, "..", "helpers");
  if (fs.existsSync(helpers)) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require(helpers) as {
      createTestApp?: (o: {
        env?: Record<string, string>;
      }) => Promise<{ app: { getHttpServer(): import("http").Server }; close(): Promise<void> }>;
    };
    if (mod.createTestApp) {
      // Real contract values for limits (no override); only the Origin is aligned with this suite.
      const t = await mod.createTestApp({ env: { WEB_ORIGIN, APP_URL: WEB_ORIGIN, ...qaEnvOverrides } });
      target = t.app.getHttpServer();
      closeApp = () => t.close();
      return target;
    }
  }
  throw new Error("QA contract tests need QA_API_URL (running API) or backend/test/helpers createTestApp() (Agent 01)");
}

export async function qaClose(): Promise<void> {
  if (closeApp) await closeApp();
  closeApp = undefined;
  target = undefined;
}

/** A cookie-keeping client that sends the allowed Origin on every request. */
export async function client(): Promise<TestAgent> {
  return request.agent(await qaTarget()).set("Origin", WEB_ORIGIN) as unknown as TestAgent;
}

/** Stateless request (no cookie jar), Origin set unless `origin === null`. */
export async function raw(origin: string | null = WEB_ORIGIN) {
  const t = await qaTarget();
  const r = request(t);
  const wrap = <T extends { set(k: string, v: string): T }>(req: T) => (origin ? req.set("Origin", origin) : req);
  return {
    get: (p: string) => wrap(r.get(p)),
    post: (p: string) => wrap(r.post(p)),
    put: (p: string) => wrap(r.put(p)),
    patch: (p: string) => wrap(r.patch(p)),
    delete: (p: string) => wrap(r.delete(p)),
  };
}

export const uniqueEmail = (tag: string) => `qa-${tag}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}@example.test`;
export const uniquePhone = () => `018${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
export const PASSWORD = "QaTest12345";

export async function registerCustomer(agent: TestAgent, tag = "cust") {
  const body = { fullName: "কিউএ গ্রাহক", email: uniqueEmail(tag), phone: uniquePhone(), password: PASSWORD };
  const res = await agent.post(`${PREFIX}/auth/register`).send(body);
  if (res.status !== 201) throw new Error(`register failed ${res.status} ${JSON.stringify(res.body)}`);
  return { ...body, user: res.body as { id: string } };
}

export const ROLES = ["support", "catalog_manager", "order_manager", "admin"] as const;
export type StaffRole = (typeof ROLES)[number];

export function staffCredentials(role: StaffRole) {
  const key = role.toUpperCase();
  return {
    email: process.env[`QA_STAFF_${key}_EMAIL`] ?? `${role.replace("_", "-")}@example.test`,
    password: process.env[`QA_STAFF_${key}_PASSWORD`] ?? process.env.QA_STAFF_PASSWORD ?? "",
  };
}

export async function staffAgent(role: StaffRole): Promise<TestAgent | null> {
  const cred = staffCredentials(role);
  if (!cred.password) return null;
  const agent = await client();
  const res = await withRetryOn429(() => agent.post(`${PREFIX}/auth/login`).send(cred));
  if (res.status >= 300) throw new Error(`staff login ${role} (${cred.email}) failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

/**
 * Retries a request after 429 (honouring Retry-After, max 65 s) so long route sweeps are not distorted by the
 * global 120/min/IP limit. The rate limiter itself is verified separately in qa-rate-limit.
 */
export async function withRetryOn429<T extends { status: number; headers: Record<string, string> }>(
  send: () => Promise<T>,
  attempts = 3,
): Promise<T> {
  let res = await send();
  for (let i = 0; i < attempts && res.status === 429; i++) {
    const wait = Math.min(Number(res.headers["retry-after"]) || 60, 65);
    await new Promise((r) => setTimeout(r, wait * 1000));
    res = await send();
  }
  return res;
}

/** Error body contract `{ code, message, fieldErrors?, requestId }`. */
export function expectErrorShape(body: unknown, code?: string) {
  const b = body as Record<string, unknown>;
  expect(typeof b.code).toBe("string");
  expect(b.code).toMatch(/^[A-Z][A-Z_]+$/);
  expect(typeof b.message).toBe("string");
  expect((b.message as string).length).toBeGreaterThan(0);
  expect(typeof b.requestId).toBe("string");
  expect(JSON.stringify(b)).not.toMatch(/\bat [\w.<>]+ \(|node_modules|\.ts:\d+|PrismaClient|SELECT |stack/i);
  if (code) expect(b.code).toBe(code);
}

/** Recursively finds JSON paths whose key or value looks like a secret. */
export function findSecrets(value: unknown, at = "$"): string[] {
  const hits: string[] = [];
  if (Array.isArray(value)) value.forEach((v, i) => hits.push(...findSecrets(v, `${at}[${i}]`)));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (/password|passwordHash|hash$|tokenHash|secret|salt|sessionToken|resetToken|verificationToken|apiKey/i.test(k))
        hits.push(`${at}.${k}`);
      hits.push(...findSecrets(v, `${at}.${k}`));
    }
  } else if (typeof value === "string" && /^\$argon2|^\$2[aby]\$/.test(value)) hits.push(`${at} (hash value)`);
  return hits;
}

/** Recursively finds money-like numeric fields with more than 2 decimals or money encoded as strings. */
export function findBadMoney(value: unknown, at = "$"): string[] {
  const hits: string[] = [];
  const moneyKey =
    /^(price|compareAtPrice|salePrice|unitPrice|lineTotal|subtotal|discount|total|shipping|shippingTotal|shippingFee|tax|taxTotal|amount|grandTotal|discountTotal|refunded|refundedAmount|minPrice|maxPrice)$/i;
  if (Array.isArray(value)) value.forEach((v, i) => hits.push(...findBadMoney(v, `${at}[${i}]`)));
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      if (moneyKey.test(k) && v !== null && v !== undefined) {
        if (typeof v !== "number") hits.push(`${at}.${k} is ${typeof v} (${JSON.stringify(v)})`);
        else if (Math.abs(Math.round(v * 100) - v * 100) > 1e-6) hits.push(`${at}.${k}=${v} has >2 decimals`);
        else if (v < 0) hits.push(`${at}.${k}=${v} is negative`);
      }
      hits.push(...findBadMoney(v, `${at}.${k}`));
    }
  }
  return hits;
}
