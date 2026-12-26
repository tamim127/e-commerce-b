import { Injectable } from "@nestjs/common";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsDateString, IsOptional, IsString, IsUUID, MaxLength } from "class-validator";
import type { Page } from "@/common/contracts";
import type { Prisma } from "@/generated/prisma/client";
import { PrismaService } from "@/prisma/prisma.service";
import { PageQueryDto, paging, toPage } from "./admin-common";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class AuditLogQueryDto extends PageQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() actorId?: string;
  @ApiPropertyOptional({ description: "Exact action or prefix ending in '.', e.g. 'order.'" })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  action?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) entityType?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) entityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
}

export interface AuditLogItem {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  ip: string | null;
  requestId: string | null;
  createdAt: Date;
  actor: { id: string; fullName: string; email: string } | null;
}

/** Read side of A01's AuditLog (A06 owns the admin viewer). Newest first. */
@Injectable()
export class AuditLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(q: AuditLogQueryDto): Promise<Page<AuditLogItem>> {
    const { page, pageSize, skip, take } = paging(q);
    const where: Prisma.AuditLogWhereInput = {
      ...(q.actorId ? { actorId: q.actorId } : {}),
      ...(q.action ? (q.action.endsWith(".") ? { action: { startsWith: q.action } } : { action: q.action }) : {}),
      ...(q.entityType ? { entityType: q.entityType } : {}),
      ...(q.entityId ? { entityId: q.entityId } : {}),
      ...(q.from || q.to ? { createdAt: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lte: new Date(q.to) } : {}) } } : {}),
    };
    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          metadata: true,
          ip: true,
          requestId: true,
          createdAt: true,
          actor: { select: { id: true, fullName: true, email: true } },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);
    return toPage(items, total, page, pageSize);
  }

  /** Distinct entity types and action prefixes for the filter dropdowns. */
  async facets(): Promise<{ entityTypes: string[]; actions: string[] }> {
    const [types, actions] = await Promise.all([
      this.prisma.auditLog.findMany({ distinct: ["entityType"], select: { entityType: true }, orderBy: { entityType: "asc" }, take: 100 }),
      this.prisma.auditLog.findMany({ distinct: ["action"], select: { action: true }, orderBy: { action: "asc" }, take: 300 }),
    ]);
    return { entityTypes: types.map((t) => t.entityType), actions: actions.map((a) => a.action) };
  }
}
