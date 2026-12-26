import type { NextFunction, Request, Response } from "express";
import { DEFAULT_MESSAGES, ErrorCode } from "./error-codes";
import { resolveRequestId } from "./request-id";

/** What the guards need from the pg pool (also satisfied by a test double). */
export interface PoolStats {
  readonly waitingCount: number;
}

export interface LoadShedOptions {
  /** Reject when MORE than this many requests wait for a connection. 0 disables shedding. */
  queueMax: number;
  retryAfterSeconds: number;
  /** A handler still running after this long is answered 503. 0 disables the timeout. */
  handlerTimeoutMs: number;
}

/** Paths never shed or timed out: orchestrator probes must always answer, provider webhooks must be received. */
export function isProtectedPath(path: string): boolean {
  return /^\/(health(\/|$)|api\/v1\/payments\/webhooks\/)/.test(path);
}

/** Long-running by design (CSV exports, uploads): exempt from the handler timeout only. */
export function isLongRunningPath(path: string): boolean {
  return /\/export(\/|$|\.)|^\/api\/v1\/admin\/media(\/|$)/.test(path);
}

/**
 * Public catalogue/content GETs that are answered by PublicCacheService. A cache HIT touches no database connection, so a deep
 * pool queue must not reject it (during an overload the hot pages are exactly what should keep working). The cache itself
 * sheds the MISSES (PublicCacheService.setShedGuard), so protection of the database is unchanged.
 */
export function isCachedPublicRead(method: string | undefined, path: string): boolean {
  if (method !== "GET" && method !== "HEAD") return false;
  return /^\/api\/v1\/(products(\/|$)|categories(\/|$)|brands$|search\/suggestions$|content\/(home|site|pages\/[^/]+)$|campaigns\/active$|deals\/today$)/.test(
    path,
  );
}

function sendUnavailable(res: Response, req: Request, code: "SERVICE_UNAVAILABLE", retryAfter: number): void {
  if (res.headersSent) return;
  res.setHeader("Retry-After", String(retryAfter));
  res.status(503).json({ code: ErrorCode[code], message: DEFAULT_MESSAGES[code], requestId: resolveRequestId(req, res) });
}

/**
 * Load shedding + handler timeout (H3). When the database pool queue is deeper than `queueMax`, new requests fail fast with
 * 503 and `Retry-After` instead of piling up and hanging for 30 s (a queue that only grows turns a spike into an outage).
 * A request whose handler is still running after `handlerTimeoutMs` is answered 503 too (the handler cannot be cancelled,
 * but the client is released and the server-side statement timeout bounds the damage).
 */
export function loadSheddingMiddleware(pool: PoolStats, opts: LoadShedOptions, onShed?: () => void) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const path = req.path;
    if (isProtectedPath(path)) return next();
    if (opts.queueMax > 0 && pool.waitingCount > opts.queueMax && !isCachedPublicRead(req.method, path)) {
      onShed?.();
      return sendUnavailable(res, req, "SERVICE_UNAVAILABLE", opts.retryAfterSeconds);
    }
    if (opts.handlerTimeoutMs > 0 && !isLongRunningPath(path)) {
      const timer = setTimeout(() => sendUnavailable(res, req, "SERVICE_UNAVAILABLE", opts.retryAfterSeconds), opts.handlerTimeoutMs);
      timer.unref();
      const clear = () => clearTimeout(timer);
      res.once("finish", clear);
      res.once("close", clear);
    }
    next();
  };
}
