import { SetMetadata, createParamDecorator, type ExecutionContext } from "@nestjs/common";

/** Attached to `request.user` by the global AuthGuard (Agent 03). */
export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  /** Flattened permission strings such as "products:write". "*" means every permission (admin). */
  permissions: string[];
  sessionId: string;
}

export const IS_PUBLIC_KEY = "auth:isPublic";
export const OPTIONAL_AUTH_KEY = "auth:optional";
export const PERMISSIONS_KEY = "auth:permissions";

/** Default policy is DENY: every route requires a session unless it is marked with one of these. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
/** Route works for guests and signed-in users; `request.user` is set when a valid session exists. */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_KEY, true);
/** Requires a session AND every listed permission (see engineering/API_CONTRACTS.md for the catalogue). */
export const RequirePermissions = (...permissions: string[]) => SetMetadata(PERMISSIONS_KEY, permissions);

export const CROSS_SITE_CALLBACK_KEY = "auth:crossSiteCallback";
/**
 * DECISION_LOG (A05 request, TL decided): payment-provider browser returns that arrive as a cross-site form POST.
 * Honoured by the guard ONLY together with @Public(): skips the Origin check and never reads the session cookie.
 * Allowed on exactly one route (POST /payments/sslcommerz/return/:outcome); a guard test enforces that.
 */
export const CrossSiteCallback = () => SetMetadata(CROSS_SITE_CALLBACK_KEY, true);

export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthenticatedUser | undefined => {
  return ctx.switchToHttp().getRequest().user;
});
