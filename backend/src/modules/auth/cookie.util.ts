import type { CookieOptions, Request, Response } from "express";
import { SESSION_COOKIE, type AuthConfig } from "./auth.config";

/** Reads `kb_session` from cookie-parser's `req.cookies`, falling back to the raw Cookie header. */
export function readSessionCookie(req: Request): string | undefined {
  const parsed = (req as Request & { cookies?: Record<string, unknown> }).cookies?.[SESSION_COOKIE];
  if (typeof parsed === "string" && parsed) return parsed;
  const header = req.headers?.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === SESSION_COOKIE) {
      const raw = part.slice(eq + 1).trim();
      try {
        return decodeURIComponent(raw) || undefined;
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export function sessionCookieOptions(config: AuthConfig): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: config.cookieSecure,
    path: "/",
    domain: config.cookieDomain,
  };
}

export function setSessionCookie(res: Response, token: string, config: AuthConfig, maxAgeMs: number = config.sessionAbsoluteMs): void {
  res.cookie(SESSION_COOKIE, token, { ...sessionCookieOptions(config), maxAge: maxAgeMs });
}

export function clearSessionCookie(res: Response, config: AuthConfig): void {
  res.clearCookie(SESSION_COOKIE, sessionCookieOptions(config));
}

export function clientIp(req: Request): string | undefined {
  return req.ip || req.socket?.remoteAddress || undefined;
}

export function userAgent(req: Request): string | undefined {
  const ua = req.headers?.["user-agent"];
  return typeof ua === "string" ? ua.slice(0, 300) : undefined;
}
