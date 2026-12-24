import { Logger } from "@nestjs/common";
import { isIP } from "node:net";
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

/**
 * Rate-limit key for an address. IPv4 and IPv4-mapped IPv6 are used as is; every other IPv6 address is reduced to its
 * /64 prefix, because one subscriber normally owns a whole /64 and can rotate through 2^64 addresses (a per-address
 * limit would be useless against IPv6). Everything is lower-cased and fully expanded so equivalent spellings match.
 */
export function ipRateKey(ip: string | undefined | null): string {
  if (!ip) return "unknown";
  let v = ip.trim().toLowerCase();
  if (v.startsWith("::ffff:") && v.includes(".")) v = v.slice(7);
  if (!v.includes(":")) return v;
  const zone = v.indexOf("%");
  if (zone >= 0) v = v.slice(0, zone);
  const groups = expandIpv6(v);
  if (!groups) return v;
  return `${groups.slice(0, 4).join(":")}::/64`;
}

/** Expands an IPv6 literal to 8 four-digit hex groups; null when it is not valid IPv6. */
function expandIpv6(v: string): string[] | null {
  if (!isIP(v)) return null;
  let head = v;
  let tail = "";
  if (v.includes("::")) {
    const parts = v.split("::");
    if (parts.length !== 2) return null;
    [head, tail] = parts;
  }
  const toGroups = (s: string): string[] => (s === "" ? [] : s.split(":"));
  let h = toGroups(head);
  let t = toGroups(tail);
  // Embedded IPv4 (::1.2.3.4) -> two hex groups.
  const fix = (arr: string[]): string[] => {
    const last = arr[arr.length - 1];
    if (last && last.includes(".")) {
      const o = last.split(".").map(Number);
      return [...arr.slice(0, -1), ((o[0] << 8) | o[1]).toString(16), ((o[2] << 8) | o[3]).toString(16)];
    }
    return arr;
  };
  h = fix(h);
  t = fix(t);
  const missing = 8 - h.length - t.length;
  if (missing < 0 || (!v.includes("::") && missing !== 0)) return null;
  return [...h, ...Array<string>(v.includes("::") ? missing : 0).fill("0"), ...t].map((g) => g.padStart(4, "0"));
}
