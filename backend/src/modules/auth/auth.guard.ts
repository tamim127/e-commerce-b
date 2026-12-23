import { Inject, Injectable, type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { Request } from "express";
import {
  AppError,
  CROSS_SITE_CALLBACK_KEY,
  IS_PUBLIC_KEY,
  OPTIONAL_AUTH_KEY,
  PERMISSIONS_KEY,
  type AuthenticatedUser,
} from "@/common/contracts";
import { AUTH_CONFIG, type AuthConfig } from "./auth.config";
import { readSessionCookie } from "./cookie.util";
import { checkOrigin } from "./origin.util";
import { hasAllPermissions } from "./permissions.util";
import { SessionService } from "./session.service";

export type AccessDecision = "allow" | "unauthenticated" | "forbidden";

/** Pure policy: default DENY; @Public and @OptionalAuth open the route; @RequirePermissions needs every permission. */
export function decideAccess(input: {
  isPublic: boolean;
  optional: boolean;
  required: readonly string[];
  user: AuthenticatedUser | undefined;
}): AccessDecision {
  if (input.isPublic) return "allow";
  if (!input.user) return input.optional && input.required.length === 0 ? "allow" : "unauthenticated";
  if (input.required.length && !hasAllPermissions(input.user.permissions, input.required)) return "forbidden";
  return "allow";
}

/**
 * Global guard (registered as APP_GUARD by AuthModule). Order of checks:
 * 1. CSRF origin check for unsafe methods (see origin.util.ts) - applies to every route, public included.
 *    Exception: @Public() + @CrossSiteCallback() (payment-provider browser returns) skip this check
 *    and never read the session cookie. @CrossSiteCallback() alone is ignored.
 * 2. Public routes: allowed without touching the session store.
 * 3. Session from the `kb_session` cookie (hashed lookup, sliding/absolute expiry, ACTIVE users only);
 *    `request.user` is set once per request and reused if the guard runs again.
 * 4. decideAccess(): 401 UNAUTHENTICATED / 403 FORBIDDEN.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== "http") return true;
    const req = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) ?? false;
    const optional = this.reflector.getAllAndOverride<boolean>(OPTIONAL_AUTH_KEY, targets) ?? false;
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, targets) ?? [];
    const crossSite = this.reflector.getAllAndOverride<boolean>(CROSS_SITE_CALLBACK_KEY, targets) ?? false;

    // @CrossSiteCallback is honoured only with @Public: no Origin check, and the session cookie is never read.
    if (isPublic && crossSite) return true;

    const token = readSessionCookie(req);
    const origin = checkOrigin({
      method: req.method,
      origin: headerValue(req.headers.origin),
      referer: headerValue(req.headers.referer),
      hasSessionCookie: !!token,
      allowedOrigins: this.config.allowedOrigins,
    });
    if (origin === "deny")
      throw new AppError(403, "FORBIDDEN", "অনুরোধটি অনুমোদিত উৎস থেকে আসেনি।", { details: { reason: "ORIGIN_MISMATCH" } });

    if (isPublic) return true;

    if (!req.user && token) {
      const user = await this.sessions.resolve(token);
      if (user) req.user = user;
    }

    const decision = decideAccess({ isPublic, optional, required, user: req.user });
    if (decision === "unauthenticated") throw new AppError(401, "UNAUTHENTICATED", "অনুগ্রহ করে লগইন করুন।");
    if (decision === "forbidden") throw new AppError(403, "FORBIDDEN", "এই কাজটি করার অনুমতি আপনার নেই।");
    return true;
  }
}

function headerValue(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
