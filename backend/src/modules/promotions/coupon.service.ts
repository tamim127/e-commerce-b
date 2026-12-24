import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser, type Page } from "../../common/contracts";
import { Prisma, type Coupon } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { paisaToDecimalString, paisaToTaka, takaToPaisa, toPaisa, toPaisaOrNull } from "../catalog/domain/money";
import { evaluateCouponRules, normalizeCouponCode, type CouponEvaluation, type CouponRecord } from "./domain/coupon-rules";
import type { CouponsQueryDto, CreateCouponDto, UpdateCouponDto } from "./dto/promotions.dto";
import { PricingService } from "./pricing.service";

type Db = PrismaService | Prisma.TransactionClient;

export interface CouponLine {
  productId: string;
  variantId: string | null;
  quantity: number;
  /** Server-computed unit price in paisa; when omitted the current effective price is loaded. */
  unitPricePaisa?: number;
}

export function toCouponRecord(c: Coupon): CouponRecord {
  return {
    id: c.id,
    code: c.code,
    description: c.description ?? "",
    type: c.type,
    value: c.type === "PERCENT" ? Number(c.value.toString()) : toPaisa(c.value),
    minSubtotalPaisa: toPaisa(c.minSubtotal),
    maxDiscountPaisa: toPaisaOrNull(c.maxDiscount),
    startsAt: c.startsAt,
    endsAt: c.expiresAt,
    usageLimit: c.usageLimit,
    perUserLimit: c.perUserLimit,
    usedCount: c.usedCount,
    isActive: c.isActive,
    firstOrderOnly: c.firstOrderOnly,
  };
}

export function toAdminCouponDto(c: Coupon) {
  return {
    id: c.id,
    code: c.code,
    type: c.type,
    value: c.type === "PERCENT" ? Number(c.value.toString()) : paisaToTaka(toPaisa(c.value)),
    minSubtotal: paisaToTaka(toPaisa(c.minSubtotal)),
    maxDiscount: c.maxDiscount === null ? null : paisaToTaka(toPaisa(c.maxDiscount)),
    description: c.description,
    startsAt: c.startsAt,
    expiresAt: c.expiresAt,
    usageLimit: c.usageLimit,
    perUserLimit: c.perUserLimit,
    usedCount: c.usedCount,
    isActive: c.isActive,
    firstOrderOnly: c.firstOrderOnly,
    isPublic: c.isPublic,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
  };
}

/** Public, non-sensitive coupon info for cart/checkout responses. */
export function toPublicCoupon(record: CouponRecord, discountPaisa: number, freeShipping: boolean) {
  return {
    code: record.code,
    description: record.description || null,
    type: record.type,
    value: record.type === "PERCENT" ? record.value : paisaToTaka(record.value),
    discount: paisaToTaka(discountPaisa),
    freeShipping,
  };
}

const NOT_FOUND = () => new AppError(404, "NOT_FOUND", "কুপনটি পাওয়া যায়নি");

/** Who is buying, for the first-order rule. Any field may be missing (guests before checkout). */
export interface CustomerIdentity {
  userId?: string | null;
  email?: string | null;
  phone?: string | null;
}

/**
 * Earlier non-cancelled orders of a customer, matched by account, email (case-insensitive) or phone.
 * `excludeOrderId` skips the order being placed. Returns 0 when nothing identifies the customer.
 */
export async function priorOrderCount(db: Db, who: CustomerIdentity, excludeOrderId?: string): Promise<number> {
  const or: Prisma.OrderWhereInput[] = [];
  if (who.userId) or.push({ userId: who.userId });
  if (who.email) or.push({ customerEmail: { equals: who.email.trim().toLowerCase(), mode: "insensitive" } });
  if (who.phone) or.push({ customerPhone: who.phone });
  if (or.length === 0) return 0;
  return db.order.count({
    where: { OR: or, status: { not: "CANCELLED" }, ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}) },
  });
}

@Injectable()
export class CouponService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
    private readonly audit: AuditService,
  ) {}

  private async subtotalPaisa(lines: CouponLine[], db: Db): Promise<number> {
    const missing = lines.filter((l) => l.unitPricePaisa === undefined);
    const prices = new Map<string, number>();
    if (missing.length) {
      const at = new Date();
      const products = await db.product.findMany({ where: { id: { in: missing.map((l) => l.productId) } }, include: { variants: true } });
      const rules = await this.pricing.rulesFor(
        products.map((p) => p.id),
        at,
        db,
      );
      for (const l of missing) {
        const p = products.find((x) => x.id === l.productId);
        if (!p) continue;
        const v = l.variantId ? (p.variants.find((x) => x.id === l.variantId) ?? null) : null;
        prices.set(`${l.productId}:${l.variantId ?? ""}`, this.pricing.price(rules, p, v, at).unitPrice);
      }
    }
    return lines.reduce((sum, l) => sum + l.quantity * (l.unitPricePaisa ?? prices.get(`${l.productId}:${l.variantId ?? ""}`) ?? 0), 0);
  }

  /**
   * Contract for cart and checkout (A05): evaluates `code` against the lines' subtotal, the coupon window,
   * global usage limit and the user's redemptions. Never throws for an invalid coupon: returns `{ ok: false, reason, message }`.
   */
  async evaluate(
    lines: CouponLine[],
    code: string,
    userId?: string | null,
    db: Db = this.prisma,
    now: Date = new Date(),
  ): Promise<CouponEvaluation> {
    const normalized = normalizeCouponCode(code);
    const coupon = normalized ? await db.coupon.findUnique({ where: { code: normalized } }) : null;
    const record = coupon ? toCouponRecord(coupon) : null;
    const userRedemptions =
      coupon && userId && coupon.perUserLimit !== null ? await db.couponRedemption.count({ where: { couponId: coupon.id, userId } }) : 0;
    const priorOrders = coupon?.firstOrderOnly && userId ? await this.priorOrdersForUser(userId, db) : 0;
    return evaluateCouponRules(record, {
      subtotalPaisa: await this.subtotalPaisa(lines, db),
      now,
      userId: userId ?? null,
      userRedemptions,
      priorOrders,
    });
  }

  /** Earlier non-cancelled orders of a signed-in customer (account, account email or account phone). */
  async priorOrdersForUser(userId: string, db: Db = this.prisma): Promise<number> {
    const user = await db.user.findUnique({ where: { id: userId }, select: { email: true, phone: true } });
    return priorOrderCount(db, { userId, email: user?.email ?? null, phone: user?.phone ?? null });
  }

  /**
   * Evaluates several coupons against the same lines with the same rules as `evaluate` (coupon wallet, best coupon).
   * The subtotal, the customer's prior orders and their redemptions are loaded once.
   */
  async evaluateMany(
    lines: CouponLine[],
    coupons: readonly Coupon[],
    userId: string | null,
    db: Db = this.prisma,
    now: Date = new Date(),
  ): Promise<Array<{ coupon: Coupon; evaluation: CouponEvaluation }>> {
    if (coupons.length === 0) return [];
    const subtotalPaisa = await this.subtotalPaisa(lines, db);
    const priorOrders = userId && coupons.some((c) => c.firstOrderOnly) ? await this.priorOrdersForUser(userId, db) : 0;
    const limited = coupons.filter((c) => c.perUserLimit !== null).map((c) => c.id);
    const redemptions = new Map<string, number>();
    if (userId && limited.length) {
      const rows = await db.couponRedemption.groupBy({ by: ["couponId"], where: { userId, couponId: { in: limited } }, _count: true });
      for (const r of rows) redemptions.set(r.couponId, r._count);
    }
    return coupons.map((coupon) => ({
      coupon,
      evaluation: evaluateCouponRules(toCouponRecord(coupon), {
        subtotalPaisa,
        now,
        userId,
        userRedemptions: redemptions.get(coupon.id) ?? 0,
        priorOrders,
      }),
    }));
  }

  /** Coupons that may be shown to shoppers right now: active, public, started, not expired, global limit not reached. */
  async publicCandidates(db: Db = this.prisma, now: Date = new Date()): Promise<Coupon[]> {
    const rows = await db.coupon.findMany({
      where: {
        isActive: true,
        isPublic: true,
        AND: [{ OR: [{ startsAt: null }, { startsAt: { lte: now } }] }, { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
      },
      orderBy: [{ expiresAt: { sort: "asc", nulls: "last" } }, { code: "asc" }],
      take: 100,
    });
    return rows.filter((c) => c.usageLimit === null || c.usedCount < c.usageLimit);
  }

  /**
   * Contract for order creation (A05), inside the order transaction: re-checks the global limit atomically
   * (conditional increment), re-checks the per-user limit, and writes the CouponRedemption row.
   * Throws AppError 422 COUPON_INVALID when the coupon can no longer be used.
   */
  async redeem(
    tx: Prisma.TransactionClient,
    input: { couponId: string; orderId: string; userId?: string | null; amountPaisa: number },
  ): Promise<void> {
    const coupon = await tx.coupon.findUnique({ where: { id: input.couponId } });
    if (!coupon) throw new AppError(422, "COUPON_INVALID", "কুপনটি সঠিক নয়");
    if (coupon.firstOrderOnly) await this.assertFirstOrder(tx, input.orderId);
    if (coupon.perUserLimit !== null) {
      if (!input.userId) throw new AppError(422, "COUPON_INVALID", "এই কুপন ব্যবহার করতে লগইন করুন");
      // Serialise redemptions of the same user for this coupon.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`coupon:${coupon.id}:${input.userId}`}))`;
      const used = await tx.couponRedemption.count({ where: { couponId: coupon.id, userId: input.userId } });
      if (used >= coupon.perUserLimit) throw new AppError(422, "COUPON_INVALID", "আপনি এই কুপনটি সর্বোচ্চ সংখ্যক বার ব্যবহার করেছেন");
    }
    const updated = await tx.$executeRaw`
      UPDATE coupons SET used_count = used_count + 1, updated_at = now()
      WHERE id = ${coupon.id}::uuid AND is_active AND (usage_limit IS NULL OR used_count < usage_limit)`;
    if (updated === 0) throw new AppError(422, "COUPON_INVALID", "কুপনটির ব্যবহারসীমা শেষ হয়ে গেছে");
    await tx.couponRedemption.create({
      data: { couponId: coupon.id, orderId: input.orderId, userId: input.userId ?? null, amount: paisaToDecimalString(input.amountPaisa) },
    });
  }

  /**
   * First-order rule at order time (guests included): the order's account, email and phone must not have any other
   * non-cancelled order. Advisory locks on the email and phone serialise concurrent first orders of one customer.
   */
  private async assertFirstOrder(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
    const order = await tx.order.findUnique({ where: { id: orderId }, select: { userId: true, customerEmail: true, customerPhone: true } });
    if (!order) throw new AppError(422, "COUPON_INVALID", "কুপনটি সঠিক নয়");
    const keys = [`first-order:email:${order.customerEmail.toLowerCase()}`, `first-order:phone:${order.customerPhone}`];
    if (order.userId) keys.push(`first-order:user:${order.userId}`);
    for (const key of keys.sort()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    const prior = await priorOrderCount(tx, { userId: order.userId, email: order.customerEmail, phone: order.customerPhone }, orderId);
    if (prior > 0)
      throw new AppError(422, "COUPON_INVALID", "এই কুপনটি শুধু প্রথম অর্ডারে ব্যবহার করা যাবে", { details: { reason: "FIRST_ORDER_ONLY" } });
  }

  /** Optional for A05 (cancelled orders): give the usage back. No-op when the order has no redemption. */
  async releaseForOrder(tx: Prisma.TransactionClient, orderId: string): Promise<void> {
    const redemptions = await tx.couponRedemption.findMany({ where: { orderId } });
    for (const r of redemptions) {
      await tx.couponRedemption.delete({ where: { id: r.id } });
      await tx.$executeRaw`UPDATE coupons SET used_count = GREATEST(used_count - 1, 0), updated_at = now() WHERE id = ${r.couponId}::uuid`;
    }
  }

  // ───────────── admin ─────────────

  async list(q: CouponsQueryDto): Promise<Page<ReturnType<typeof toAdminCouponDto>>> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Prisma.CouponWhereInput = {
      ...(q.q ? { code: { contains: q.q.toUpperCase() } } : {}),
      ...(q.isActive !== undefined ? { isActive: q.isActive } : {}),
    };
    const [total, rows] = await Promise.all([
      this.prisma.coupon.count({ where }),
      this.prisma.coupon.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "asc" }], skip: (page - 1) * pageSize, take: pageSize }),
    ]);
    return { items: rows.map(toAdminCouponDto), total, page, pageSize };
  }

  async get(id: string) {
    const c = await this.prisma.coupon.findUnique({ where: { id } });
    if (!c) throw NOT_FOUND();
    const redemptions = await this.prisma.couponRedemption.count({ where: { couponId: id } });
    return { ...toAdminCouponDto(c), redemptions };
  }

  private validate(merged: {
    type: string;
    value?: number;
    maxDiscount?: number | null;
    startsAt?: string | Date | null;
    expiresAt?: string | Date | null;
  }): void {
    const errors: Record<string, string> = {};
    const value = merged.value ?? 0;
    if (merged.type === "PERCENT" && (value <= 0 || value > 100)) errors.value = "শতাংশ ০ থেকে ১০০ এর মধ্যে দিন";
    if (merged.type === "FIXED" && value <= 0) errors.value = "ছাড়ের পরিমাণ শূন্যের বেশি হতে হবে";
    if (merged.type === "FREE_SHIPPING" && value !== 0) errors.value = "ফ্রি ডেলিভারি কুপনের মান ০ হবে";
    if (merged.type === "FREE_SHIPPING" && merged.maxDiscount) errors.maxDiscount = "ফ্রি ডেলিভারি কুপনে সর্বোচ্চ ছাড় প্রযোজ্য নয়";
    if (merged.startsAt && merged.expiresAt && new Date(merged.startsAt) >= new Date(merged.expiresAt))
      errors.expiresAt = "শেষের সময় শুরুর পরে হতে হবে";
    if (Object.keys(errors).length)
      throw new AppError(400, "VALIDATION_FAILED", "প্রদত্ত তথ্য সঠিক নয়। অনুগ্রহ করে চিহ্নিত ঘরগুলো ঠিক করুন।", { fieldErrors: errors });
  }

  private valueDecimal(type: string, value: number | undefined): string {
    if (type === "FREE_SHIPPING") return "0.00";
    return paisaToDecimalString(takaToPaisa(value ?? 0));
  }

  async create(dto: CreateCouponDto, actor: AuthenticatedUser, req: Request) {
    this.validate({ ...dto, value: dto.value ?? 0 });
    try {
      const c = await this.prisma.$transaction(async (tx) => {
        const created = await tx.coupon.create({
          data: {
            code: dto.code,
            type: dto.type,
            value: this.valueDecimal(dto.type, dto.value),
            minSubtotal: paisaToDecimalString(takaToPaisa(dto.minSubtotal ?? 0)),
            maxDiscount: dto.maxDiscount == null ? null : paisaToDecimalString(takaToPaisa(dto.maxDiscount)),
            description: dto.description,
            startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
            expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
            usageLimit: dto.usageLimit ?? null,
            perUserLimit: dto.perUserLimit ?? null,
            isActive: dto.isActive ?? true,
            firstOrderOnly: dto.firstOrderOnly ?? false,
            isPublic: dto.isPublic ?? true,
          },
        });
        await this.audit.record(
          {
            actorId: actor.id,
            action: "coupon.create",
            entityType: "Coupon",
            entityId: created.id,
            metadata: { code: created.code, type: created.type },
            ...auditContext(req),
          },
          tx,
        );
        return created;
      });
      return toAdminCouponDto(c);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
        throw new AppError(409, "CONFLICT", "এই কোডের কুপন ইতিমধ্যে আছে", { fieldErrors: { code: "এই কোডের কুপন ইতিমধ্যে আছে" } });
      }
      throw err;
    }
  }

  async update(id: string, dto: UpdateCouponDto, actor: AuthenticatedUser, req: Request) {
    const current = await this.prisma.coupon.findUnique({ where: { id } });
    if (!current) throw NOT_FOUND();
    const type = dto.type ?? current.type;
    const value =
      dto.value ??
      (type === current.type ? (current.type === "PERCENT" ? Number(current.value.toString()) : toPaisa(current.value) / 100) : undefined);
    this.validate({
      type,
      value,
      maxDiscount: dto.maxDiscount === undefined ? (current.maxDiscount ? 1 : null) : dto.maxDiscount,
      startsAt: dto.startsAt === undefined ? current.startsAt : dto.startsAt,
      expiresAt: dto.expiresAt === undefined ? current.expiresAt : dto.expiresAt,
    });
    const c = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.coupon.update({
        where: { id },
        data: {
          type,
          value: dto.type !== undefined || dto.value !== undefined ? this.valueDecimal(type, value) : undefined,
          minSubtotal: dto.minSubtotal === undefined ? undefined : paisaToDecimalString(takaToPaisa(dto.minSubtotal)),
          maxDiscount:
            dto.maxDiscount === undefined
              ? undefined
              : dto.maxDiscount === null
                ? null
                : paisaToDecimalString(takaToPaisa(dto.maxDiscount)),
          description: dto.description,
          startsAt: dto.startsAt === undefined ? undefined : dto.startsAt ? new Date(dto.startsAt) : null,
          expiresAt: dto.expiresAt === undefined ? undefined : dto.expiresAt ? new Date(dto.expiresAt) : null,
          usageLimit: dto.usageLimit,
          perUserLimit: dto.perUserLimit,
          isActive: dto.isActive,
          firstOrderOnly: dto.firstOrderOnly,
          isPublic: dto.isPublic,
        },
      });
      await this.audit.record(
        {
          actorId: actor.id,
          action: "coupon.update",
          entityType: "Coupon",
          entityId: id,
          metadata: { code: updated.code, changes: dto },
          ...auditContext(req),
        },
        tx,
      );
      return updated;
    });
    return toAdminCouponDto(c);
  }

  async remove(id: string, actor: AuthenticatedUser, req: Request): Promise<void> {
    const c = await this.prisma.coupon.findUnique({ where: { id }, include: { _count: { select: { redemptions: true, orders: true } } } });
    if (!c) throw NOT_FOUND();
    if (c._count.redemptions > 0 || c._count.orders > 0) {
      throw new AppError(409, "CONFLICT", "কুপনটি অর্ডারে ব্যবহৃত হয়েছে; মুছে না দিয়ে নিষ্ক্রিয় করুন", {
        details: { redemptions: c._count.redemptions },
      });
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.cart.updateMany({ where: { couponId: id }, data: { couponId: null } });
      await tx.coupon.delete({ where: { id } });
      await this.audit.record(
        {
          actorId: actor.id,
          action: "coupon.delete",
          entityType: "Coupon",
          entityId: id,
          metadata: { code: c.code },
          ...auditContext(req),
        },
        tx,
      );
    });
  }
}
