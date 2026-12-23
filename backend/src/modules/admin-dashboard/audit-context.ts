import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import type { AuthenticatedUser } from "@/common/contracts";
import { auditContext } from "@/modules/audit/audit.service";

/** Who did a staff mutation, passed from controllers to services for `AuditService.record`. */
export interface AuditContext {
  actorId: string | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

export function auditContextFrom(req: Request & { user?: AuthenticatedUser }): AuditContext {
  return { actorId: req.user?.id ?? null, ...auditContext(req) };
}

/** `@Audit() ctx: AuditContext` in a controller handler. */
export const Audit = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuditContext => {
  return auditContextFrom(ctx.switchToHttp().getRequest());
});
