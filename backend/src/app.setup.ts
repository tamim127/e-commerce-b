import { Logger as NestLogger, RequestMethod, type INestApplication } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Server } from "node:http";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import { Logger } from "nestjs-pino";
import { appConfig, type AppConfig } from "./config/app.config";
import { AllExceptionsFilter } from "./common/all-exceptions.filter";
import { forwardedForWarningMiddleware } from "./common/client-ip";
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
export function applyServerTimeouts(server: Server, http: { keepAliveTimeoutMs: number; headersTimeoutMs: number }): void {
  server.keepAliveTimeout = http.keepAliveTimeoutMs;
  server.headersTimeout = http.headersTimeoutMs;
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
  if (cfg.isProduction && cfg.trustProxy === false) {
    new NestLogger("ClientIp").warn(
      "TRUST_PROXY=false in production: behind TLS proxy -> Next -> API every client shares one rate-limit bucket (D14)",
    );
  }

  applyServerTimeouts(app.getHttpServer() as Server, cfg.http);

  app.use(requestIdMiddleware);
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
