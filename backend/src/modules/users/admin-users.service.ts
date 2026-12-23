import { Injectable } from "@nestjs/common";
import { AppError, type AuthenticatedUser, type Page } from "@/common/contracts";
import { PrismaService } from "@/prisma/prisma.service";
import { AuditService } from "../audit/audit.service";
import { CUSTOMER_ROLE } from "../auth/auth.service";
import { hasAllPermissions } from "../auth/permissions.util";
import type { Prisma } from "../../generated/prisma/client";
import type { CustomerListQueryDto, PageQueryDto, UpdateUserStatusDto } from "./dto/users.dto";

export interface CustomerListItem {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  status: string;
  emailVerified: boolean;
  orderCount: number;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface CustomerDetail extends CustomerListItem {
  roles: string[];
  addresses: Array<{
    id: string;
    label: string;
    fullName: string;
    phone: string;
    division: string;
    district: string;
    upazila: string;
    addressLine: string;
    isDefault: boolean;
  }>;
  recentOrders: Array<{ orderNumber: string; status: string; paymentStatus: string; grandTotal: number; createdAt: Date }>;
}

export interface StaffListItem {
  id: string;
  fullName: string;
  email: string;
  status: string;
  roles: Array<{ id: string; name: string }>;
  lastLoginAt: Date | null;
  createdAt: Date;
}

export interface AuditCtx {
  ip?: string | null;
  userAgent?: string | null;
  requestId?: string | null;
}

const notFound = () => new AppError(404, "NOT_FOUND", "ব্যবহারকারী পাওয়া যায়নি।");

export function pageArgs(q: PageQueryDto): { page: number; pageSize: number; skip: number; take: number } {
  const page = q.page ?? 1;
  const pageSize = Math.min(q.pageSize ?? 20, 100);
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

export function customerOrderBy(sort: string | undefined): Prisma.UserOrderByWithRelationInput {
  const s = sort ?? "-createdAt";
  const desc = s.startsWith("-");
  const field = (desc ? s.slice(1) : s) as "createdAt" | "fullName" | "email";
  return { [field]: desc ? "desc" : "asc" };
}

/** Staff = users holding any role other than `customer`. */
const staffWhere: Prisma.UserWhereInput = { deletedAt: null, roles: { some: { role: { name: { not: CUSTOMER_ROLE } } } } };

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async listCustomers(q: CustomerListQueryDto): Promise<Page<CustomerListItem>> {
    const { page, pageSize, skip, take } = pageArgs(q);
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      roles: { some: { role: { name: CUSTOMER_ROLE } } },
      ...(q.status ? { status: q.status } : {}),
      ...(q.q
        ? {
            OR: [
              { fullName: { contains: q.q, mode: "insensitive" } },
              { email: { contains: q.q.toLowerCase() } },
              { phone: { contains: q.q.replace(/[\s-]/g, "") } },
            ],
          }
        : {}),
    };
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [customerOrderBy(q.sort), { id: "asc" }],
        skip,
        take,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
          emailVerifiedAt: true,
          lastLoginAt: true,
          createdAt: true,
          _count: { select: { orders: true } },
        },
      }),
    ]);
    return {
      items: rows.map((r) => ({
        id: r.id,
        fullName: r.fullName,
        email: r.email,
        phone: r.phone,
        status: r.status,
        emailVerified: !!r.emailVerifiedAt,
        orderCount: r._count.orders,
        lastLoginAt: r.lastLoginAt,
        createdAt: r.createdAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async getCustomer(id: string): Promise<CustomerDetail> {
    const r = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        status: true,
        emailVerifiedAt: true,
        lastLoginAt: true,
        createdAt: true,
        _count: { select: { orders: true } },
        roles: { select: { role: { select: { name: true } } } },
        addresses: {
          orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
          select: {
            id: true,
            label: true,
            fullName: true,
            phone: true,
            division: true,
            district: true,
            upazila: true,
            addressLine: true,
            isDefault: true,
          },
        },
        orders: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: { orderNumber: true, status: true, paymentStatus: true, grandTotal: true, createdAt: true },
        },
      },
    });
    if (!r) throw notFound();
    return {
      id: r.id,
      fullName: r.fullName,
      email: r.email,
      phone: r.phone,
      status: r.status,
      emailVerified: !!r.emailVerifiedAt,
      orderCount: r._count.orders,
      lastLoginAt: r.lastLoginAt,
      createdAt: r.createdAt,
      roles: r.roles.map((x) => x.role.name).sort(),
      addresses: r.addresses,
      recentOrders: r.orders.map((o) => ({ ...o, grandTotal: Number(o.grandTotal) })),
    };
  }

  /**
   * ACTIVE <-> SUSPENDED. Suspending revokes every session of the user immediately.
   * Rules: nobody changes their own status; changing a staff member's status also needs `roles:manage`.
   */
  async setStatus(
    actor: AuthenticatedUser,
    id: string,
    dto: UpdateUserStatusDto,
    ctx: AuditCtx,
  ): Promise<{ id: string; status: string; revokedSessions: number }> {
    if (actor.id === id) throw new AppError(403, "FORBIDDEN", "নিজের অ্যাকাউন্টের স্ট্যাটাস পরিবর্তন করা যায় না।");
    return this.prisma.$transaction(async (tx) => {
      const target = await tx.user.findFirst({
        where: { id, deletedAt: null },
        select: { id: true, status: true, roles: { select: { role: { select: { name: true } } } } },
      });
      if (!target) throw notFound();
      const isStaff = target.roles.some((r) => r.role.name !== CUSTOMER_ROLE);
      if (isStaff && !hasAllPermissions(actor.permissions, ["roles:manage"])) {
        throw new AppError(403, "FORBIDDEN", "স্টাফ অ্যাকাউন্টের স্ট্যাটাস পরিবর্তনের অনুমতি আপনার নেই।");
      }
      let revokedSessions = 0;
      if (target.status !== dto.status) {
        await tx.user.update({ where: { id }, data: { status: dto.status } });
      }
      if (dto.status === "SUSPENDED") {
        const res = await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
        revokedSessions = res.count;
      }
      await this.audit.record(
        {
          actorId: actor.id,
          action: "user.status_change",
          entityType: "User",
          entityId: id,
          metadata: { from: target.status, to: dto.status, reason: dto.reason ?? null, revokedSessions, staff: isStaff },
          ...ctx,
        },
        tx,
      );
      return { id, status: dto.status, revokedSessions };
    });
  }

  async listStaff(q: PageQueryDto): Promise<Page<StaffListItem>> {
    const { page, pageSize, skip, take } = pageArgs(q);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where: staffWhere }),
      this.prisma.user.findMany({
        where: staffWhere,
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        skip,
        take,
        select: {
          id: true,
          fullName: true,
          email: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          roles: { select: { role: { select: { id: true, name: true } } } },
        },
      }),
    ]);
    return {
      items: rows.map((r) => ({ ...r, roles: r.roles.map((x) => x.role).sort((a, b) => a.name.localeCompare(b.name)) })),
      total,
      page,
      pageSize,
    };
  }
}
