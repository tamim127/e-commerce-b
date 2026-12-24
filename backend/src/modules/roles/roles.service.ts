import { Injectable } from "@nestjs/common";
import { AppError, type AuthenticatedUser } from "@/common/contracts";
import { PrismaService } from "@/prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { isUniqueViolation } from "../auth/auth.service";
import { hasAllPermissions, isAssignablePermission, WILDCARD } from "../auth/permissions.util";
import type { Prisma } from "../../generated/prisma/client";
import type { AuditCtx } from "../users/admin-users.service";
import type { CreateRoleDto, UpdateRoleDto } from "./dto/roles.dto";

export interface RoleView {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  permissions: string[];
  userCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export const ADMIN_ROLE = "admin";

type Tx = Prisma.TransactionClient;

const roleSelect = {
  id: true,
  name: true,
  description: true,
  isSystem: true,
  createdAt: true,
  updatedAt: true,
  permissions: { select: { permission: { select: { key: true } } } },
  _count: { select: { users: true } },
} as const;

function toView(r: {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  createdAt: Date;
  updatedAt: Date;
  permissions: Array<{ permission: { key: string } }>;
  _count: { users: number };
}): RoleView {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    permissions: r.permissions.map((p) => p.permission.key).sort(),
    userCount: r._count.users,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

const notFound = () => new AppError(404, "NOT_FOUND", "রোলটি পাওয়া যায়নি।");
const protectedRole = () => new AppError(403, "ROLE_PROTECTED", "সিস্টেম রোল পরিবর্তন বা মুছে ফেলা যায় না।");
const escalation = () => new AppError(403, "FORBIDDEN", "নিজের নেই এমন অনুমতি অন্য কাউকে দেওয়া যায় না।");

/**
 * Roles and role assignment. Rules:
 * - System roles (seeded: customer, support, catalog_manager, order_manager, admin) are read-only.
 * - No privilege escalation: a staff member can only create roles with, or assign roles granting,
 *   permissions they hold themselves ("*" holders can do everything).
 * - Nobody changes their own roles; the last active `admin` cannot lose the role.
 * - Every change is written to the audit log in the same transaction.
 */
@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(): Promise<RoleView[]> {
    const rows = await this.prisma.role.findMany({ orderBy: [{ isSystem: "desc" }, { name: "asc" }], select: roleSelect });
    return rows.map(toView);
  }

  listPermissions(): Promise<Array<{ key: string; description: string | null }>> {
    return this.prisma.permission.findMany({ orderBy: { key: "asc" }, select: { key: true, description: true } });
  }

  async create(actor: AuthenticatedUser, dto: CreateRoleDto, ctx: AuditCtx): Promise<RoleView> {
    const keys = await this.validatePermissionKeys(actor, dto.permissions);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const role = await tx.role.create({
          data: {
            name: dto.name,
            description: dto.description ?? null,
            isSystem: false,
            permissions: { create: keys.map((k) => ({ permission: { connect: { key: k } } })) },
          },
          select: roleSelect,
        });
        await this.audit.record(
          {
            actorId: actor.id,
            action: "role.create",
            entityType: "Role",
            entityId: role.id,
            metadata: { name: role.name, permissions: keys },
            ...ctx,
          },
          tx,
        );
        return toView(role);
      });
    } catch (err) {
      if (isUniqueViolation(err))
        throw new AppError(409, "CONFLICT", "এই নামে একটি রোল আগেই আছে।", { fieldErrors: { name: "এই নামে একটি রোল আগেই আছে" } });
      throw err;
    }
  }

  async update(actor: AuthenticatedUser, id: string, dto: UpdateRoleDto, ctx: AuditCtx): Promise<RoleView> {
    const role = await this.prisma.role.findUnique({ where: { id }, select: roleSelect });
    if (!role) throw notFound();
    if (role.isSystem) throw protectedRole();
    const before = toView(role);
    const keys = dto.permissions ? await this.validatePermissionKeys(actor, dto.permissions) : undefined;
    // Editing a role also requires holding its current permissions (otherwise one could strip/alter a more powerful role).
    if (!hasAllPermissions(actor.permissions, before.permissions)) throw escalation();
    return this.prisma.$transaction(async (tx) => {
      if (keys) {
        await tx.rolePermission.deleteMany({ where: { roleId: id } });
        const perms = await tx.permission.findMany({ where: { key: { in: keys } }, select: { id: true } });
        if (perms.length) await tx.rolePermission.createMany({ data: perms.map((p) => ({ roleId: id, permissionId: p.id })) });
      }
      const updated = await tx.role.update({
        where: { id },
        data: { ...(dto.description !== undefined ? { description: dto.description } : {}) },
        select: roleSelect,
      });
      const after = toView(updated);
      await this.audit.record(
        {
          actorId: actor.id,
          action: "role.update",
          entityType: "Role",
          entityId: id,
          metadata: {
            name: after.name,
            before: { description: before.description, permissions: before.permissions },
            after: { description: after.description, permissions: after.permissions },
          },
          ...ctx,
        },
        tx,
      );
      return after;
    });
  }

  async remove(actor: AuthenticatedUser, id: string, ctx: AuditCtx): Promise<void> {
    const role = await this.prisma.role.findUnique({ where: { id }, select: roleSelect });
    if (!role) throw notFound();
    if (role.isSystem) throw protectedRole();
    if (role._count.users > 0)
      throw new AppError(409, "ROLE_IN_USE", "রোলটি কিছু ব্যবহারকারীকে দেওয়া আছে; আগে তাদের রোল পরিবর্তন করুন।", {
        details: { userCount: role._count.users },
      });
    if (!hasAllPermissions(actor.permissions, toView(role).permissions)) throw escalation();
    await this.prisma.$transaction(async (tx) => {
      await tx.role.delete({ where: { id } });
      await this.audit.record(
        { actorId: actor.id, action: "role.delete", entityType: "Role", entityId: id, metadata: { name: role.name }, ...ctx },
        tx,
      );
    });
  }

  /** Replaces a user's roles. */
  async assign(actor: AuthenticatedUser, userId: string, roleIds: string[], ctx: AuditCtx): Promise<{ userId: string; roles: string[] }> {
    if (actor.id === userId) throw new AppError(403, "FORBIDDEN", "নিজের রোল পরিবর্তন করা যায় না।");
    const unique = [...new Set(roleIds)];
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { id: true, roles: { select: { role: { select: { id: true, name: true } } } } },
      });
      if (!user) throw new AppError(404, "NOT_FOUND", "ব্যবহারকারী পাওয়া যায়নি।");
      const roles = await tx.role.findMany({
        where: { id: { in: unique } },
        select: { id: true, name: true, permissions: { select: { permission: { select: { key: true } } } } },
      });
      if (roles.length !== unique.length) {
        throw new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়।", { fieldErrors: { roleIds: "এক বা একাধিক রোল পাওয়া যায়নি" } });
      }
      const before = user.roles.map((r) => r.role);
      const added = roles.filter((r) => !before.some((b) => b.id === r.id));
      const removed = before.filter((b) => !unique.includes(b.id));
      // Escalation check covers both granting and taking away roles the actor could not grant.
      const touchedIds = [...added.map((r) => r.id), ...removed.map((r) => r.id)];
      const touched = await tx.role.findMany({
        where: { id: { in: touchedIds } },
        select: { permissions: { select: { permission: { select: { key: true } } } } },
      });
      const touchedKeys = touched.flatMap((r) => r.permissions.map((p) => p.permission.key));
      if (!hasAllPermissions(actor.permissions, touchedKeys)) throw escalation();
      if (removed.some((r) => r.name === ADMIN_ROLE)) await this.assertNotLastAdmin(tx, userId);

      await tx.userRole.deleteMany({ where: { userId, roleId: { in: removed.map((r) => r.id) } } });
      if (added.length) await tx.userRole.createMany({ data: added.map((r) => ({ userId, roleId: r.id, grantedById: actor.id })) });
      // A role change ends every session of that user (H4): a session issued under the old privileges (or with the
      // customer-length lifetime) must not survive; they sign in again and get the lifetime of their new role.
      if (added.length || removed.length) {
        await tx.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      }
      const after = roles.map((r) => r.name).sort();
      await this.audit.record(
        {
          actorId: actor.id,
          action: "user.roles_change",
          entityType: "User",
          entityId: userId,
          metadata: {
            before: before.map((r) => r.name).sort(),
            after,
            added: added.map((r) => r.name),
            removed: removed.map((r) => r.name),
          },
          ...ctx,
        },
        tx,
      );
      return { userId, roles: after };
    });
  }

  private async assertNotLastAdmin(tx: Tx, userId: string): Promise<void> {
    const others = await tx.user.count({
      where: { id: { not: userId }, deletedAt: null, status: "ACTIVE", roles: { some: { role: { name: ADMIN_ROLE } } } },
    });
    if (others === 0) throw new AppError(409, "LAST_ADMIN", "শেষ সক্রিয় অ্যাডমিনের অ্যাডমিন রোল সরানো যায় না।");
  }

  /** Keys must be assignable (catalogue / "*" / "resource:*"), exist in the Permission table and be held by the actor. */
  private async validatePermissionKeys(actor: AuthenticatedUser, keys: string[]): Promise<string[]> {
    const unique = [...new Set(keys.map((k) => k.trim()))].sort();
    const invalid = unique.filter((k) => !isAssignablePermission(k));
    const existing = await this.prisma.permission.findMany({ where: { key: { in: unique } }, select: { key: true } });
    const missing = unique.filter((k) => !existing.some((e) => e.key === k));
    const bad = [...new Set([...invalid, ...missing])];
    if (bad.length) {
      throw new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়।", {
        fieldErrors: { permissions: `অজানা অনুমতি: ${bad.join(", ")}` },
      });
    }
    if (unique.includes(WILDCARD) && !actor.permissions.includes(WILDCARD)) throw escalation();
    if (!hasAllPermissions(actor.permissions, unique)) throw escalation();
    return unique;
  }
}
