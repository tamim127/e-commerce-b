import type { IncomingMessage, ServerResponse } from "node:http";
import type { Params } from "nestjs-pino";
import type { AppConfig } from "../config/app.config";
import { resolveRequestId } from "./request-id";

/**
 * Paths removed from every log line. Request bodies are not logged at all; these cover headers and any
 * object a developer passes to the logger. Keep in sync with engineering/contracts/api-foundation.md.
 */
export const REDACT_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  'req.headers["x-api-key"]',
  'req.headers["idempotency-key"]',
  'req.headers["x-internal-caller"]',
  'headers["x-internal-caller"]',
  'res.headers["set-cookie"]',
  "headers.authorization",
  "headers.cookie",
  'headers["set-cookie"]',
  "password",
  "currentPassword",
  "newPassword",
  "passwordHash",
  "token",
  "accessToken",
  "refreshToken",
  "sessionToken",
  "secret",
  "*.password",
  "*.currentPassword",
  "*.newPassword",
  "*.passwordHash",
  "*.token",
  "*.accessToken",
  "*.refreshToken",
  "*.sessionToken",
  "*.secret",
  "*.cookie",
  "*.*.password",
  "*.*.token",
];

/** Query parameters whose values never reach the logs (e.g. `/newsletter/confirm?token=...`). */
const SENSITIVE_QUERY = /([?&](?:token|password|code|signature|session|key)=)[^&#]*/gi;

export function maskUrl(url: string | undefined): string | undefined {
  return url?.replace(SENSITIVE_QUERY, "$1[Redacted]");
}

export function buildLoggerParams(cfg: AppConfig): Params {
  return {
    pinoHttp: {
      level: cfg.logLevel,
      genReqId: (req: IncomingMessage, res: ServerResponse) => resolveRequestId(req, res),
      // Top-level `requestId` on the request line AND on every log written while handling the request.
      customProps: (req: IncomingMessage) => ({ requestId: (req as IncomingMessage & { id?: unknown }).id }),
      redact: { paths: REDACT_PATHS, censor: "[Redacted]" },
      autoLogging: { ignore: (req: IncomingMessage) => req.url === "/health" || req.url === "/health/ready" },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info"),
      serializers: {
        req: (req: { id?: unknown; method?: string; url?: string; remoteAddress?: string }) => ({
          id: req.id,
          method: req.method,
          url: maskUrl(req.url),
          remoteAddress: req.remoteAddress,
        }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      },
      transport: cfg.logPretty ? { target: "pino-pretty", options: { singleLine: true, translateTime: "SYS:HH:MM:ss" } } : undefined,
    },
  };
}
