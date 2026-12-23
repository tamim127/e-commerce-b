import { Inject, Injectable } from "@nestjs/common";
import type { Request, Response } from "express";
import type { AuthenticatedUser } from "@/common/contracts";
import { PrismaService } from "@/prisma/prisma.service";
import { AUTH_CONFIG, type AuthConfig } from "./auth.config";
import { clientIp, setSessionCookie, userAgent } from "./cookie.util";
import { generateToken, hashToken, isPlausibleToken } from "./crypto.util";

export interface SessionView {
  id: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  ip: string | null;
  userAgent: string | null;
  current: boolean;
}

/** Sliding expiry capped by the absolute expiry. Exported for unit tests. */
export function nextExpiry(now: Date, idleMs: number, absoluteExpiresAt: Date): Date {
  return new Date(Math.min(now.getTime() + idleMs, absoluteExpiresAt.getTime()));
}

export function isSessionLive(s: { revokedAt: Date | null; expiresAt: Date; absoluteExpiresAt: Date }, now: Date): boolean {
  return !s.revokedAt && s.expiresAt.getTime() > now.getTime() && s.absoluteExpiresAt.getTime() > now.getTime();
}

/** Loads the user's role names and flattened permission keys. */
export const userRoleInclude = {
  roles: { include: { role: { include: { permissions: { include: { permission: { select: { key: true } } } } } } } },
} as const;

export function flattenRoles(userRoles: Array<{ role: { name: string; permissions: Array<{ permission: { key: string } }> } }>): {
  roles: string[];
  permissions: string[];
} {
  const roles = userRoles.map((ur) => ur.role.name).sort();
  const permissions = [...new Set(userRoles.flatMap((ur) => ur.role.permissions.map((rp) => rp.permission.key)))].sort();
  return { roles, permissions };
}

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  /** Creates a session, sets the cookie and returns the session id. The raw token never leaves this method except in the cookie. */
  async create(userId: string, req: Request, res: Response, now = new Date()): Promise<string> {
    const token = generateToken();
    const absoluteExpiresAt = new Date(now.getTime() + this.config.sessionAbsoluteMs);
    const session = await this.prisma.session.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: nextExpiry(now, this.config.sessionIdleMs, absoluteExpiresAt),
        absoluteExpiresAt,
        lastSeenAt: now,
        ip: clientIp(req)?.slice(0, 64),
        userAgent: userAgent(req),
      },
      select: { id: true },
    });
    setSessionCookie(res, token, this.config);
    return session.id;
  }

  /** Resolves a cookie token to an ACTIVE user with roles and permissions, sliding the expiry. Null when invalid. */
  async resolve(token: string, now = new Date()): Promise<AuthenticatedUser | null> {
    if (!isPlausibleToken(token)) return null;
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { include: userRoleInclude } },
    });
    if (!session || !isSessionLive(session, now)) return null;
    const user = session.user;
    if (user.status !== "ACTIVE" || user.deletedAt) return null;

    if (now.getTime() - session.lastSeenAt.getTime() > this.config.sessionTouchIntervalMs) {
      await this.prisma.session.update({
        where: { id: session.id },
        data: { lastSeenAt: now, expiresAt: nextExpiry(now, this.config.sessionIdleMs, session.absoluteExpiresAt) },
      });
    }
    const { roles, permissions } = flattenRoles(user.roles);
    return { id: user.id, email: user.email, fullName: user.fullName, roles, permissions, sessionId: session.id };
  }

  async list(userId: string, currentSessionId: string, now = new Date()): Promise<SessionView[]> {
    const rows = await this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: now }, absoluteExpiresAt: { gt: now } },
      orderBy: { lastSeenAt: "desc" },
      select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, ip: true, userAgent: true },
    });
    return rows.map((r) => ({ ...r, current: r.id === currentSessionId }));
  }

  /** Revokes one of the user's own sessions. Returns false when it does not exist or belongs to someone else. */
  async revoke(userId: string, sessionId: string, now = new Date()): Promise<boolean> {
    const { count } = await this.prisma.session.updateMany({ where: { id: sessionId, userId, revokedAt: null }, data: { revokedAt: now } });
    return count > 0;
  }

  async revokeById(sessionId: string, now = new Date()): Promise<void> {
    await this.prisma.session.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: now } });
  }

  /** Revokes all sessions of a user, optionally keeping one (the caller's current session). */
  async revokeAll(userId: string, exceptSessionId?: string, now = new Date()): Promise<number> {
    const { count } = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
      data: { revokedAt: now },
    });
    return count;
  }
}
