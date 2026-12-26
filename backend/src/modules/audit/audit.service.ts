import { Injectable, Logger } from "@nestjs/common";
import type { Request } from "express";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";

export interface AuditEntry {
  /** User id of the staff member/customer acting; null for system or anonymous actions. */
  actorId: string | null | undefined;
  /** Dotted verb, e.g. "product.update", "order.status_change", "auth.login". */
  action: string;
  /** Model name, e.g. "Product", "Order". */
  entityType: string;
  entityId?: string | null;
  /** Small JSON object: changed fields, before/after values. Never secrets or full PII. */
  metadata?: Record<string, unknown> | null;
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

/** Keys removed from metadata before it is stored (defence in depth; callers should not pass them). */
const SECRET_KEYS = /^(password|passwordHash|currentPassword|newPassword|token|tokenHash|secret|accessToken|refreshToken|cookie)$/i;

export function scrubMetadata(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((v) => scrubMetadata(v, depth + 1));
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEYS.test(k)) out[k] = "[Redacted]";
    else if (typeof v === "bigint") out[k] = v.toString();
    else if (v !== undefined) out[k] = scrubMetadata(v, depth + 1);
  }
  return out;
}

/** ip / userAgent / requestId from an Express request, for `record({ ...auditContext(req), ... })`. */
export function auditContext(req: Request): Pick<AuditEntry, "ip" | "userAgent" | "requestId"> {
  const ua = req.headers["user-agent"];
  const id = (req as Request & { id?: unknown }).id;
  return {
    ip: req.ip?.slice(0, 64) ?? null,
    userAgent: typeof ua === "string" ? ua.slice(0, 512) : null,
    requestId: typeof id === "string" ? id.slice(0, 80) : null,
  };
}

type Tx = Prisma.TransactionClient;

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Appends one audit row. Pass `tx` to write it inside the caller's transaction (recommended for state
   * changes, so the audit row and the change commit together). Without `tx` a failure to write the audit
   * row is logged and rethrown.
   */
  async record(entry: AuditEntry, tx?: Tx): Promise<void> {
    const client = tx ?? this.prisma;
    const metadata = entry.metadata == null ? Prisma.DbNull : (scrubMetadata(entry.metadata) as Prisma.InputJsonValue);
    try {
      await client.auditLog.create({
        data: {
          actorId: entry.actorId ?? null,
          action: entry.action.slice(0, 120),
          entityType: entry.entityType.slice(0, 80),
          entityId: entry.entityId ? String(entry.entityId).slice(0, 80) : null,
          metadata,
          ip: entry.ip?.slice(0, 64) ?? null,
          userAgent: entry.userAgent?.slice(0, 512) ?? null,
          requestId: entry.requestId?.slice(0, 80) ?? null,
        },
      });
    } catch (err) {
      this.logger.error({ err, action: entry.action, entityType: entry.entityType }, "Failed to write audit log");
      throw err;
    }
  }
}
