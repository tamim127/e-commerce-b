/**
 * Writes the OpenAPI document to a file without starting the HTTP server or connecting to the database
 * (providers are constructed but app.init()/onModuleInit is never called).
 *
 *   cd backend && npx ts-node --transpile-only -r tsconfig-paths/register tools/export-openapi.ts [out=openapi.json]
 *
 * (Not tsx: esbuild does not emit the decorator metadata Nest DI needs.)
 *
 * DATABASE_URL only has to be syntactically valid (env validation); no connection is made.
 */
import "reflect-metadata";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";

async function main(): Promise<void> {
  // Env must be set before AppModule is imported: ConfigModule.forRoot() validates at import time.
  if (!process.env.DATABASE_URL) process.env.DATABASE_URL = "postgresql://postgres:postgres@localhost:54329/kb_dev";
  if (!process.env.LOG_LEVEL) process.env.LOG_LEVEL = "silent";
  const { AppModule } = await import("../src/app.module");
  const { API_PREFIX, buildOpenApiDocument, PREFIX_EXCLUDES } = await import("../src/app.setup");
  const out = resolve(process.argv[2] ?? "openapi.json");
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false, abortOnError: false });
  app.setGlobalPrefix(API_PREFIX, { exclude: PREFIX_EXCLUDES });
  const doc = buildOpenApiDocument(app);
  writeFileSync(out, JSON.stringify(doc, null, 2) + "\n", "utf8");
  console.warn(`OpenAPI ${doc.openapi}: ${Object.keys(doc.paths).length} paths -> ${out}`);
  await app.close();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
