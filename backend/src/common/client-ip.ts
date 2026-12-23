import { Logger } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

/**
 * Client IP (FS-101, DECISION_LOG D14). The API never parses X-Forwarded-For itself: Express derives `req.ip` from the
 * socket address and the `trust proxy` setting (TRUST_PROXY), and every rate limit, audit row and session uses `req.ip`.
 * Behind TLS proxy -> Next -> API, TRUST_PROXY=1 makes `req.ip` the right-most X-Forwarded-For entry, i.e. the address
 * the TLS proxy appended. Next must pass the incoming X-Forwarded-For through unchanged (rewrites do that already;
 * server-side fetches must copy it, see the D14 "Requests" note for A08).
 */
export function clientIp(req: Pick<Request, "ip" | "socket">): string | undefined {
  const ip = req.ip || req.socket?.remoteAddress || undefined;
  // IPv4 clients on a dual-stack socket appear as ::ffff:a.b.c.d; use one form so both share a rate-limit bucket.
  return ip?.startsWith("::ffff:") && ip.includes(".") ? ip.slice(7) : ip;
}

/**
 * Logs ONE warning per process when a request carries X-Forwarded-For while TRUST_PROXY=false: the API is behind a
 * proxy (Next) that it does not trust, so every client shares one rate-limit bucket. Does not change behaviour.
 */
export function forwardedForWarningMiddleware(trustProxy: boolean | number | string) {
  const logger = new Logger("ClientIp");
  let warned = trustProxy !== false;
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!warned && req.headers["x-forwarded-for"] !== undefined) {
      warned = true;
      logger.warn(
        "X-Forwarded-For received but TRUST_PROXY=false: all clients behind the proxy share one rate-limit bucket " +
          "(set TRUST_PROXY=1 behind TLS proxy -> Next -> API; see DECISION_LOG D14)",
      );
    }
    next();
  };
}
