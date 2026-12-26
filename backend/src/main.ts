import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module";
import { configureApp } from "./app.setup";
import { appConfig, type AppConfig } from "./config/app.config";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, rawBody: true });
  configureApp(app);
  const cfg = app.get<AppConfig>(appConfig.KEY);
  await app.listen(cfg.port);
}

bootstrap().catch((err: unknown) => {
  // Logger may not exist yet (e.g. env validation failed): write plainly and exit non-zero.
  console.error(err instanceof Error ? (err.stack ?? err.message) : err);
  process.exit(1);
});
