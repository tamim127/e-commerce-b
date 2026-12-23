/**
 * Integration boot check (A01): boots AppModule exactly like createTestApp (+ optional extra, not yet registered
 * modules) against DATABASE_URL, then probes health, OpenAPI and a few public routes.
 *
 *   cd backend && DATABASE_URL=... npx ts-node --transpile-only -r tsconfig-paths/register tools/boot-check.ts [catalog/catalog.module:CatalogModule,...]
 */
import "reflect-metadata";
import { Test } from "@nestjs/testing";
import type { NestExpressApplication } from "@nestjs/platform-express";
import request from "supertest";
const B = "../src";
async function main() {
  process.env.LOG_LEVEL = process.env.LOG_LEVEL || "error";
  process.env.NODE_ENV = "test";
  const { AppModule } = await import(B + "/app.module");
  const { configureApp } = await import(B + "/app.setup");
  const extras: Array<new () => unknown> = [];
  for (const spec of (process.argv[2] || "").split(",").filter(Boolean)) {
    const [file, cls] = spec.split(":");
    extras.push((await import(B + "/modules/" + file))[cls]);
  }
  const mod = await Test.createTestingModule({ imports: [AppModule, ...extras] }).compile();
  const app = mod.createNestApplication<NestExpressApplication>({ rawBody: true, bufferLogs: true });
  configureApp(app);
  await app.init();
  const s = app.getHttpServer();
  const r1 = await request(s).get("/health/ready");
  const r2 = await request(s).get("/api/docs-json");
  console.warn("ready", r1.status, "docs", r2.status, "paths", Object.keys(r2.body.paths || {}).length);
  for (const p of [
    "/api/v1/products",
    "/api/v1/categories",
    "/api/v1/shipping/methods",
    "/api/v1/payments/methods",
    "/api/v1/content/site",
    "/api/v1/auth/me",
    "/api/v1/cart",
  ]) {
    const r = await request(s).get(p);
    console.warn(p, r.status, r.body?.code ?? "");
  }
  await app.close();
}
main().catch((e: unknown) => {
  console.error("BOOT FAILED:", e instanceof Error ? e.message : e);
  process.exit(1);
});
