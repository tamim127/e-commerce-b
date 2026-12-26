import { Logger as NestLogger, RequestMethod, type INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Server } from "node:http";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { Logger } from "nestjs-pino";
import { appConfig, type AppConfig } from "./config/app.config";
import { AllExceptionsFilter } from "./common/all-exceptions.filter";
import { defaultNoStoreMiddleware, invalidatePublicCacheOnAdminWrite } from "./common/cache-headers";
import { forwardedForWarningMiddleware } from "./common/client-ip";
import { loadSheddingMiddleware } from "./common/load-shed";
import { PrismaService } from "./prisma/prisma.service";
import { PublicCacheService } from "./common/public-cache.service";
import { requestIdMiddleware } from "./common/request-id";
import { createValidationPipe } from "./common/validation";

export const API_PREFIX = "api/v1";
export const SESSION_COOKIE = "kb_session";

/** Routes served without the `api/v1` prefix (orchestrator probes and A04's uploaded media). */
export const PREFIX_EXCLUDES = [
  { path: "health", method: RequestMethod.GET },
  { path: "health/ready", method: RequestMethod.GET },
  { path: "media/{*path}", method: RequestMethod.ALL },
];

export function buildOpenApiDocument(app: INestApplication) {
  const config = new DocumentBuilder()
    .setTitle("KroyBela API")
    .setDescription(
      "KroyBela (ক্রয়বেলা) e-commerce API. Errors: `{ code, message, fieldErrors?, details?, requestId }`. " +
        "Lists: `{ items, total, page, pageSize }`. Money: Taka numbers (2 decimals). Auth: httpOnly `kb_session` cookie.",
    )
    .setVersion("1.0")
    .addCookieAuth(SESSION_COOKIE, { type: "apiKey", in: "cookie", name: SESSION_COOKIE }, SESSION_COOKIE)
    .addServer("/")
    .build();
  return SwaggerModule.createDocument(app, config);
}

/**
 * FS-003: keep idle keep-alive sockets open longer than any proxy in front (Next rewrite proxy, load balancer),
 * so the API never closes a socket the proxy is about to reuse (proxy -> ECONNRESET -> 500). Node defaults to 5 s.
 * headersTimeout must exceed keepAliveTimeout. Settings on the server object apply to `listen()` later.
 */
export function applyServerTimeouts(
  server: Server,
  http: { keepAliveTimeoutMs: number; headersTimeoutMs: number; requestReceiveTimeoutMs?: number },
): void {
  server.keepAliveTimeout = http.keepAliveTimeoutMs;
  server.headersTimeout = http.headersTimeoutMs;
  // Max time to RECEIVE a complete request (slow-loris guard); Node's default is 300 s.
  if (http.requestReceiveTimeoutMs) server.requestTimeout = http.requestReceiveTimeoutMs;
}

/**
 * Everything that must be identical in production (main.ts) and in e2e tests (test/helpers/create-test-app.ts).
 * Call BEFORE app.init()/app.listen().
 */
export function configureApp(app: NestExpressApplication): NestExpressApplication {
  const cfg = app.get<AppConfig>(appConfig.KEY);

  app.useLogger(app.get(Logger));
  app.set("trust proxy", cfg.trustProxy);
  app.disable("x-powered-by");
  if (cfg.isProduction && cfg.allowUnsafeProductionConfig) {
    // buildAppConfig throws on unsafe production values unless this explicit opt-out is set.
    new NestLogger("Config").error(
      "ALLOW_UNSAFE_PRODUCTION_CONFIG=true: production safety checks are DISABLED. Do not run a real shop like this.",
    );
  }

  applyServerTimeouts(app.getHttpServer() as Server, cfg.http);

  app.use(requestIdMiddleware);
  // Fail fast (503 + Retry-After) when requests queue for a database connection, and release hanging handlers.
  app.use(
    loadSheddingMiddleware(
      app.get(PrismaService).pool,
      { queueMax: cfg.db.queueMax, retryAfterSeconds: cfg.db.retryAfterSeconds, handlerTimeoutMs: cfg.http.handlerTimeoutMs },
      (() => {
        let last = 0;
        return () => {
          const now = Date.now();
          if (now - last > 10_000) {
            last = now;
            new NestLogger("LoadShed").warn("database pool queue too deep: shedding requests with 503");
          }
        };
      })(),
    ),
  );
  // Every response is `no-store` unless its handler sets a public header; admin writes drop the public read cache.
  app.use(defaultNoStoreMiddleware);
  app.use(invalidatePublicCacheOnAdminWrite(app.get(PublicCacheService)));
  const publicCache = app.get(PublicCacheService);
  publicCache.setEnabled(cfg.publicCacheEnabled);
  // Cache hits never wait for the database, so only MISSES are shed when the pool queue is deep (see isCachedPublicRead).
  publicCache.setShedGuard(
    () => cfg.db.queueMax > 0 && app.get(PrismaService).pool.waitingCount > cfg.db.queueMax,
    cfg.db.retryAfterSeconds,
  );
  app.use(forwardedForWarningMiddleware(cfg.trustProxy));
  app.use(helmet());
  app.use(cookieParser());
  app.enableCors({
    origin: cfg.webOrigins,
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Accept", "Idempotency-Key", "X-Order-Token", "X-Request-Id", "X-Requested-With"],
    exposedHeaders: ["X-Request-Id", "Retry-After"],
    maxAge: 600,
  });

  app.setGlobalPrefix(API_PREFIX, { exclude: PREFIX_EXCLUDES });
  app.useGlobalPipes(createValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  if (cfg.swaggerEnabled) {
    SwaggerModule.setup("api/docs", app, () => buildOpenApiDocument(app), {
      jsonDocumentUrl: "api/docs-json",
      customSiteTitle: "KroyBela API",
    });
  }
  return app;
}
