import { HttpStatus, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError } from "../../common/contracts";
import { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { paisaToDecimalString, paisaToTaka, toPaisa } from "../checkout/domain/totals";
import type { CreateShippingMethodDto, ShippingRuleInputDto, UpdateShippingMethodDto } from "./dto/shipping.dto";
import { evaluateShipping, type ShippingContext, type ShippingMethodRule, type ShippingQuote } from "./domain/shipping-rules";

type Tx = Prisma.TransactionClient;
const withRules = { rules: { orderBy: [{ priority: "desc" as const }, { createdAt: "asc" as const }] } };
type MethodRow = Prisma.ShippingMethodGetPayload<{ include: typeof withRules }>;

export interface ShippingMethodView {
  id: string;
  code: string;
  name: string;
  nameEn: string | null;
  description: string | null;
  baseRate: number;
  freeShippingThreshold: number | null;
  minDeliveryDays: number | null;
  maxDeliveryDays: number | null;
  requiresAddress: boolean;
  /** true while the configured values are unconfirmed by the business (notes start with UNCONFIRMED). */
  unconfirmed: boolean;
}

export interface AdminShippingMethodView extends ShippingMethodView {
  isActive: boolean;
  position: number;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  rules: Array<{
    id: string;
    division: string | null;
    district: string | null;
    minSubtotal: number;
    maxSubtotal: number | null;
    rate: number;
    priority: number;
    isActive: boolean;
    notes: string | null;
  }>;
}

const NOT_FOUND = () => new AppError(HttpStatus.NOT_FOUND, "NOT_FOUND", "ডেলিভারি পদ্ধতিটি পাওয়া যায়নি।");

export function toRule(row: MethodRow): ShippingMethodRule {
  return {
    id: row.id,
    code: row.code,
    isActive: row.isActive,
    baseRatePaisa: toPaisa(row.baseRate),
    freeShippingThresholdPaisa: row.freeShippingThreshold == null ? null : toPaisa(row.freeShippingThreshold),
    rules: row.rules.map((r) => ({
      id: r.id,
      division: r.division,
      district: r.district,
      minSubtotalPaisa: toPaisa(r.minSubtotal),
      maxSubtotalPaisa: r.maxSubtotal == null ? null : toPaisa(r.maxSubtotal),
      ratePaisa: toPaisa(r.rate),
      priority: r.priority,
      isActive: r.isActive,
    })),
  };
}

function publicView(m: MethodRow): ShippingMethodView {
  return {
    id: m.id,
    code: m.code,
    name: m.name,
    nameEn: m.nameEn,
    description: m.description,
    baseRate: paisaToTaka(toPaisa(m.baseRate)),
    freeShippingThreshold: m.freeShippingThreshold == null ? null : paisaToTaka(toPaisa(m.freeShippingThreshold)),
    minDeliveryDays: m.minDeliveryDays,
    maxDeliveryDays: m.maxDeliveryDays,
    requiresAddress: m.requiresAddress,
    unconfirmed: /^\s*UNCONFIRMED/i.test(m.notes ?? ""),
  };
}

function adminView(m: MethodRow): AdminShippingMethodView {
  return {
    ...publicView(m),
    isActive: m.isActive,
    position: m.position,
    notes: m.notes,
    createdAt: m.createdAt.toISOString(),
    updatedAt: m.updatedAt.toISOString(),
    rules: m.rules.map((r) => ({
      id: r.id,
      division: r.division,
      district: r.district,
      minSubtotal: paisaToTaka(toPaisa(r.minSubtotal)),
      maxSubtotal: r.maxSubtotal == null ? null : paisaToTaka(toPaisa(r.maxSubtotal)),
      rate: paisaToTaka(toPaisa(r.rate)),
      priority: r.priority,
      isActive: r.isActive,
      notes: r.notes,
    })),
  };
}

const money = (taka: number) => paisaToDecimalString(toPaisa(taka));
const optMoney = (taka: number | null | undefined) => (taka == null ? taka : money(taka));

function ruleData(r: ShippingRuleInputDto) {
  if (r.maxSubtotal != null && r.maxSubtotal <= (r.minSubtotal ?? 0)) {
    throw new AppError(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "সর্বোচ্চ সাবটোটাল সর্বনিম্নের চেয়ে বড় হতে হবে।", {
      fieldErrors: { rules: "maxSubtotal must be greater than minSubtotal" },
    });
  }
  return {
    division: r.division ?? null,
    district: r.district ?? null,
    minSubtotal: money(r.minSubtotal ?? 0),
    maxSubtotal: r.maxSubtotal == null ? null : money(r.maxSubtotal),
    rate: money(r.rate),
    priority: r.priority ?? 0,
    isActive: r.isActive ?? true,
    notes: r.notes ?? null,
  };
}

function assertDeliveryDays(min?: number | null, max?: number | null) {
  if (min != null && max != null && max < min) {
    throw new AppError(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "সর্বোচ্চ ডেলিভারি দিন সর্বনিম্নের চেয়ে কম হতে পারে না।", {
      fieldErrors: { maxDeliveryDays: "maxDeliveryDays < minDeliveryDays" },
    });
  }
}

@Injectable()
export class ShippingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** GET /shipping/methods: active methods in display order. */
  async listActive(): Promise<ShippingMethodView[]> {
    const rows = await this.prisma.shippingMethod.findMany({
      where: { isActive: true },
      include: withRules,
      orderBy: [{ position: "asc" }, { code: "asc" }],
    });
    return rows.map(publicView);
  }

  /** Resolves an active method by id or code (checkout accepts either). */
  async findActive(idOrCode: string, tx?: Tx): Promise<MethodRow> {
    const db = tx ?? this.prisma;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrCode);
    const row = await db.shippingMethod.findFirst({
      where: { isActive: true, ...(isUuid ? { id: idOrCode } : { code: idOrCode }) },
      include: withRules,
    });
    if (!row) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "SHIPPING_METHOD_UNAVAILABLE", "নির্বাচিত ডেলিভারি পদ্ধতিটি এখন পাওয়া যাচ্ছে না।", {
        fieldErrors: { shippingMethodId: "invalid or inactive shipping method" },
      });
    }
    return row;
  }

  quote(method: MethodRow, ctx: ShippingContext): ShippingQuote {
    return evaluateShipping(toRule(method), ctx);
  }

  // ───────────── admin ─────────────

  async adminList(): Promise<AdminShippingMethodView[]> {
    const rows = await this.prisma.shippingMethod.findMany({ include: withRules, orderBy: [{ position: "asc" }, { code: "asc" }] });
    return rows.map(adminView);
  }

  async adminGet(id: string): Promise<AdminShippingMethodView> {
    const row = await this.prisma.shippingMethod.findUnique({ where: { id }, include: withRules });
    if (!row) throw NOT_FOUND();
    return adminView(row);
  }

  async create(dto: CreateShippingMethodDto, actorId: string, req: Request): Promise<AdminShippingMethodView> {
    assertDeliveryDays(dto.minDeliveryDays, dto.maxDeliveryDays);
    const rules = (dto.rules ?? []).map(ruleData);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.shippingMethod.create({
          data: {
            code: dto.code,
            name: dto.name,
            nameEn: dto.nameEn ?? null,
            description: dto.description ?? null,
            baseRate: money(dto.baseRate),
            freeShippingThreshold: optMoney(dto.freeShippingThreshold) ?? null,
            minDeliveryDays: dto.minDeliveryDays ?? null,
            maxDeliveryDays: dto.maxDeliveryDays ?? null,
            requiresAddress: dto.requiresAddress ?? true,
            isActive: dto.isActive ?? true,
            position: dto.position ?? 0,
            notes: dto.notes ?? null,
            rules: { create: rules },
          },
          include: withRules,
        });
        await this.audit.record(
          {
            actorId,
            action: "shipping_method.create",
            entityType: "ShippingMethod",
            entityId: created.id,
            metadata: { code: created.code },
            ...auditContext(req),
          },
          tx,
        );
        return created;
      });
      return adminView(row);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new AppError(HttpStatus.CONFLICT, "CONFLICT", "এই কোডের একটি ডেলিভারি পদ্ধতি আগেই আছে।", {
          fieldErrors: { code: "duplicate" },
        });
      }
      throw err;
    }
  }

  async update(id: string, dto: UpdateShippingMethodDto, actorId: string, req: Request): Promise<AdminShippingMethodView> {
    const row = await this.prisma.$transaction(async (tx) => {
      const before = await tx.shippingMethod.findUnique({ where: { id } });
      if (!before) throw NOT_FOUND();
      assertDeliveryDays(dto.minDeliveryDays ?? before.minDeliveryDays, dto.maxDeliveryDays ?? before.maxDeliveryDays);
      const data: Prisma.ShippingMethodUpdateInput = {};
      if (dto.name !== undefined) data.name = dto.name;
      if (dto.nameEn !== undefined) data.nameEn = dto.nameEn;
      if (dto.description !== undefined) data.description = dto.description;
      if (dto.baseRate !== undefined) data.baseRate = money(dto.baseRate);
      if (dto.freeShippingThreshold !== undefined) data.freeShippingThreshold = optMoney(dto.freeShippingThreshold);
      if (dto.minDeliveryDays !== undefined) data.minDeliveryDays = dto.minDeliveryDays;
      if (dto.maxDeliveryDays !== undefined) data.maxDeliveryDays = dto.maxDeliveryDays;
      if (dto.requiresAddress !== undefined) data.requiresAddress = dto.requiresAddress;
      if (dto.isActive !== undefined) data.isActive = dto.isActive;
      if (dto.position !== undefined) data.position = dto.position;
      if (dto.notes !== undefined) data.notes = dto.notes;
      if (dto.rules) {
        const rules = dto.rules.map(ruleData);
        await tx.shippingRateRule.deleteMany({ where: { shippingMethodId: id } });
        data.rules = { create: rules };
      }
      const updated = await tx.shippingMethod.update({ where: { id }, data, include: withRules });
      const changed = Object.keys(dto).filter((k) => (dto as Record<string, unknown>)[k] !== undefined);
      await this.audit.record(
        {
          actorId,
          action: "shipping_method.update",
          entityType: "ShippingMethod",
          entityId: id,
          metadata: {
            code: before.code,
            changed,
            before: {
              baseRate: before.baseRate.toString(),
              freeShippingThreshold: before.freeShippingThreshold?.toString() ?? null,
              isActive: before.isActive,
            },
          },
          ...auditContext(req),
        },
        tx,
      );
      return updated;
    });
    return adminView(row);
  }

  /** Deletes a method never used by an order; otherwise 409 (deactivate it instead, order history keeps the snapshot). */
  async remove(id: string, actorId: string, req: Request): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const method = await tx.shippingMethod.findUnique({ where: { id } });
      if (!method) throw NOT_FOUND();
      const used = await tx.order.count({ where: { shippingMethodId: id } });
      if (used > 0) {
        throw new AppError(HttpStatus.CONFLICT, "CONFLICT", "এই পদ্ধতিতে অর্ডার আছে, তাই মুছে ফেলা যাবে না। নিষ্ক্রিয় করুন।", {
          details: { orders: used },
        });
      }
      await tx.shippingMethod.delete({ where: { id } });
      await this.audit.record(
        {
          actorId,
          action: "shipping_method.delete",
          entityType: "ShippingMethod",
          entityId: id,
          metadata: { code: method.code },
          ...auditContext(req),
        },
        tx,
      );
    });
  }
}
