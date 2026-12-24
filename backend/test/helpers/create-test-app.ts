import { randomUUID } from "node:crypto";
import type { DynamicModule, Type } from "@nestjs/common";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
import type TestAgent from "supertest/lib/agent";
import { AppModule } from "../../src/app.module";
import { configureApp } from "../../src/app.setup";
import { PrismaService } from "../../src/prisma/prisma.service";
import { resetThrottleConfigCache } from "../../src/common/throttle";

/** Defaults applied to process.env for e2e tests unless the caller (or the shell) already set them. */
export const TEST_ENV_DEFAULTS: Record<string, string> = {
  NODE_ENV: "test",
  LOG_LEVEL: "silent",
  COOKIE_SECURE: "false",
  WEB_ORIGIN: "http://localhost:3000",
  APP_URL: "http://localhost:3000",
  MAIL_TRANSPORT: "outbox",
};

export interface CreateTestAppOptions {
  /** Env overrides for this test file (set before the module compiles), e.g. `{ THROTTLE_ENABLED: "false" }`. */
  env?: Record<string, string>;
  /** Override providers, e.g. `(b) => b.overrideProvider(MailService).useValue(fake)`. */
  override?: (builder: TestingModuleBuilder) => TestingModuleBuilder;
  /** Extra modules imported next to AppModule (test-only controllers). */
  imports?: Array<Type<unknown> | DynamicModule>;
}

export interface TestApp {
  app: NestExpressApplication;
  prisma: PrismaService;
  /** Stateless supertest client: `http().get("/api/v1/products")`. */
  http: () => ReturnType<typeof request>;
  /** Cookie-keeping client that also sends `Origin: WEB_ORIGIN` by default (see createAgent). */
  agent: () => TestAgent;
  close: () => Promise<void>;
}

/**
 * Boots the real AppModule exactly like main.ts (configureApp + init) against `DATABASE_URL`.
 * Usage:
 * ```ts
 * let t: TestApp;
 * beforeAll(async () => { t = await createTestApp(); await truncateAll(t.prisma); });
 * afterAll(() => t.close());
 * ```
 * Run with `DATABASE_URL=postgresql://postgres:postgres@localhost:54329/kb_aNN npm run test:e2e`.
 */
export async function createTestApp(options: CreateTestAppOptions = {}): Promise<TestApp> {
  if (!process.env.DATABASE_URL && !options.env?.DATABASE_URL) {
    throw new Error("e2e tests need DATABASE_URL (e.g. postgresql://postgres:postgres@localhost:54329/kb_a01)");
  }
  for (const [k, v] of Object.entries(TEST_ENV_DEFAULTS)) if (process.env[k] === undefined) process.env[k] = v;
  // jest sets NODE_ENV=test itself; keep it explicit for the config validation.
  if (!["development", "test", "production"].includes(process.env.NODE_ENV ?? "")) process.env.NODE_ENV = "test";
  // Isolate Redis rate-limit counters per test app (CI shares one Redis across suites).
  process.env.THROTTLE_KEY_PREFIX = `kb:test:${randomUUID().slice(0, 8)}:`;
  Object.assign(process.env, options.env ?? {});
  // Route-level limits (@OrderThrottle, ...) read a lazily cached config snapshot: forget it so this app's env applies.
  resetThrottleConfigCache();

  let builder = Test.createTestingModule({ imports: [AppModule, ...(options.imports ?? [])] });
  if (options.override) builder = options.override(builder);
  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true, rawBody: true });
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  const server = app.getHttpServer();
  const origin = (process.env.WEB_ORIGIN ?? TEST_ENV_DEFAULTS.WEB_ORIGIN).split(",")[0].trim();
  return {
    app,
    prisma,
    http: () => request(server),
    agent: () => createAgent(server, { origin }),
    close: () => app.close(),
  };
}

/**
 * supertest agent that keeps cookies between requests (kb_session, kb_cart) and sends `Origin` on every
 * request so A03's Origin check passes. Pass `{ origin: null }` to test the rejection path.
 */
export function createAgent(server: Parameters<typeof request.agent>[0], opts: { origin?: string | null } = {}): TestAgent {
  const agent = request.agent(server);
  const origin = opts.origin === undefined ? TEST_ENV_DEFAULTS.WEB_ORIGIN : opts.origin;
  if (origin) agent.set("Origin", origin);
  return agent;
}
