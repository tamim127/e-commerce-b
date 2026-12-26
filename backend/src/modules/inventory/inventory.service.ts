import { Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError, type AuthenticatedUser, type Page } from "../../common/contracts";
import { Prisma, type InventoryReason } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { StockAlertsService } from "../stock-alerts/stock-alerts.service";
import type { AdjustInventoryDto, InventoryListQueryDto, MovementsQueryDto } from "./dto/inventory.dto";

type Tx = Prisma.TransactionClient;

/** One order line as checkout sees it. `campaignId` (optional) counts the unit against a flash-sale stock limit. */
export interface StockLine {
  productId: string;
  variantId: string | null;
  quantity: number;
  campaignId?: string | null;
}

export interface StockReference {
  /** e.g. "order". */
  type?: string;
  /** e.g. the order number. */
  id: string;
  actorId?: string | null;
  note?: string;
}

export interface OutOfStockLine {
  productId: string;
  variantId: string | null;
  requested: number;
  available: number;
}

export interface InventoryRow {
  productId: string;
  variantId: string | null;
  name: string;
  slug: string;
  sku: string | null;
  label: string | null;
  status: string;
  stock: number;
  lowStockThreshold: number;
  isLow: boolean;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly stockAlerts: StockAlertsService,
  ) {}

  /** INITIAL movement for stock given when a product/variant is created (A04 catalogue only). */
  async recordInitial(
    tx: Tx,
    input: { productId: string; variantId: string | null; quantity: number; actorId?: string | null },
  ): Promise<void> {
    if (input.quantity <= 0) return;
    await tx.inventoryMovement.create({
      data: {
        productId: input.productId,
        variantId: input.variantId,
        reason: "INITIAL",
        delta: input.quantity,
        resultingStock: input.quantity,
        referenceType: "product",
        referenceId: input.productId,
        actorId: input.actorId ?? null,
      },
    });
    // A new variant with stock can answer "any variant" back-in-stock alerts of its product.
    if (input.variantId) {
      await this.stockAlerts.onStockChanged(tx, {
        productId: input.productId,
        variantId: input.variantId,
        before: 0,
        after: input.quantity,
      });
    }
  }

  /**
   * Atomically add `delta` to one stock unit. Returns the new stock, or null when it would go negative
   * (conditional UPDATE: concurrent decrements can never oversell).
   */
  private async applyDelta(tx: Tx, productId: string, variantId: string | null, delta: number): Promise<number | null> {
    const rows = variantId
      ? await tx.$queryRaw<{ stock: number }[]>`
          UPDATE product_variants SET stock = stock + ${delta}, updated_at = now()
          WHERE id = ${variantId}::uuid AND product_id = ${productId}::uuid AND stock + ${delta} >= 0
          RETURNING stock`
      : await tx.$queryRaw<{ stock: number }[]>`
          UPDATE products SET stock = stock + ${delta}, updated_at = now()
          WHERE id = ${productId}::uuid AND stock + ${delta} >= 0
          RETURNING stock`;
    return rows.length > 0 ? Number(rows[0].stock) : null;
  }

  private async currentStock(tx: Tx | PrismaService, productId: string, variantId: string | null): Promise<number> {
    if (variantId) return (await tx.productVariant.findFirst({ where: { id: variantId, productId }, select: { stock: true } }))?.stock ?? 0;
    return (await tx.product.findUnique({ where: { id: productId }, select: { stock: true } }))?.stock ?? 0;
  }

  /** Lines that would sell a product with variants without naming one, or a variant of another product. */
  private async invalidLines(tx: Tx, lines: StockLine[]): Promise<OutOfStockLine[]> {
    const products = await tx.product.findMany({
      where: { id: { in: lines.map((l) => l.productId) } },
      select: { id: true, variants: { where: { isActive: true }, select: { id: true } } },
    });
    const byId = new Map(products.map((p) => [p.id, p]));
    return lines
      .filter((l) => {
        const p = byId.get(l.productId);
        if (!p) return true;
        if (l.variantId) return !p.variants.some((v) => v.id === l.variantId);
        return p.variants.length > 0;
      })
      .map((l) => ({ productId: l.productId, variantId: l.variantId, requested: l.quantity, available: 0 }));
  }

  /**
   * Contract for checkout (A05): decrement stock for every line INSIDE the caller's transaction.
   * Conditional decrement (`stock >= qty`); on any shortage throws AppError 409 OUT_OF_STOCK with
   * `details.lines: OutOfStockLine[]` (the caller's transaction then rolls back every decrement).
   * Writes one ORDER movement per line and increments Product.soldCount (and CampaignProduct.soldCount when
   * the line carries a campaignId).
   */
  async decrementForOrder(tx: Tx, lines: StockLine[], ref: StockReference): Promise<void> {
    const merged = mergeStockLines(lines);
    for (const l of merged) {
      if (!Number.isInteger(l.quantity) || l.quantity <= 0) throw new AppError(400, "VALIDATION_FAILED", "পরিমাণ সঠিক নয়");
    }
    const invalid = await this.invalidLines(tx, merged);
    if (invalid.length) throw outOfStock(invalid);

    const failures: OutOfStockLine[] = [];
    // Stable order (product, variant) so concurrent orders lock rows in the same order (no deadlocks).
    const ordered = [...merged].sort((a, b) => `${a.productId}:${a.variantId ?? ""}`.localeCompare(`${b.productId}:${b.variantId ?? ""}`));
    for (const line of ordered) {
      const after = await this.applyDelta(tx, line.productId, line.variantId, -line.quantity);
      if (after === null) {
        failures.push({
          productId: line.productId,
          variantId: line.variantId,
          requested: line.quantity,
          available: await this.currentStock(tx, line.productId, line.variantId),
        });
        continue;
      }
      await tx.inventoryMovement.create({
        data: {
          productId: line.productId,
          variantId: line.variantId,
          reason: "ORDER",
          delta: -line.quantity,
          resultingStock: after,
          referenceType: ref.type ?? "order",
          referenceId: ref.id,
          note: ref.note,
          actorId: ref.actorId ?? null,
        },
      });
      await tx.product.update({ where: { id: line.productId }, data: { soldCount: { increment: line.quantity } } });
      if (line.campaignId) {
        await tx.campaignProduct.updateMany({
          where: { campaignId: line.campaignId, productId: line.productId, OR: [{ variantId: line.variantId }, { variantId: null }] },
          data: { soldCount: { increment: line.quantity } },
        });
      }
    }
    if (failures.length) throw outOfStock(failures);
  }

  /**
   * Contract for checkout/orders (A05): put stock back for a cancelled/returned order inside the caller's
   * transaction. Writes ORDER_CANCELLED (default) or RETURN movements and decrements soldCount (never below 0).
   * Lines for products/variants that no longer exist are skipped.
   */
  async restockForOrder(tx: Tx, lines: StockLine[], ref: StockReference & { reason?: "ORDER_CANCELLED" | "RETURN" }): Promise<void> {
    for (const line of mergeStockLines(lines)) {
      if (line.quantity <= 0) continue;
      const after = await this.applyDelta(tx, line.productId, line.variantId, line.quantity);
      if (after === null) continue;
      await this.stockAlerts.onStockChanged(tx, {
        productId: line.productId,
        variantId: line.variantId,
        before: after - line.quantity,
        after,
      });
      await tx.inventoryMovement.create({
        data: {
          productId: line.productId,
          variantId: line.variantId,
          reason: ref.reason ?? "ORDER_CANCELLED",
          delta: line.quantity,
          resultingStock: after,
          referenceType: ref.type ?? "order",
          referenceId: ref.id,
          note: ref.note,
          actorId: ref.actorId ?? null,
        },
      });
      await tx.$executeRaw`UPDATE products SET sold_count = GREATEST(sold_count - ${line.quantity}, 0) WHERE id = ${line.productId}::uuid`;
      if (line.campaignId) {
        await tx.$executeRaw`UPDATE campaign_products SET sold_count = GREATEST(sold_count - ${line.quantity}, 0)
          WHERE campaign_id = ${line.campaignId}::uuid AND product_id = ${line.productId}::uuid AND (variant_id IS NULL OR variant_id = ${line.variantId}::uuid)`;
      }
    }
  }

  async adjust(dto: AdjustInventoryDto, actor: AuthenticatedUser, req: Request) {
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      select: { id: true, name: true, deletedAt: true, variants: { select: { id: true } } },
    });
    if (!product) throw new AppError(404, "NOT_FOUND", "পণ্যটি পাওয়া যায়নি");
    const variantId = dto.variantId ?? null;
    if (product.variants.length > 0 && !variantId) {
      throw new AppError(400, "VALIDATION_FAILED", "ভ্যারিয়েন্ট নির্বাচন করুন", {
        fieldErrors: { variantId: "এই পণ্যের ভ্যারিয়েন্ট নির্বাচন করুন" },
      });
    }
    if (variantId && !product.variants.some((v) => v.id === variantId)) {
      throw new AppError(400, "VALIDATION_FAILED", "ভ্যারিয়েন্টটি এই পণ্যের নয়", { fieldErrors: { variantId: "ভ্যারিয়েন্টটি এই পণ্যের নয়" } });
    }
    if ((dto.delta === undefined) === (dto.setTo === undefined)) {
      throw new AppError(400, "VALIDATION_FAILED", "delta অথবা setTo এর যেকোনো একটি দিন", {
        fieldErrors: { delta: "delta অথবা setTo এর যেকোনো একটি দিন" },
      });
    }

    const movement = await this.prisma.$transaction(async (tx) => {
      let delta = dto.delta ?? 0;
      if (dto.setTo !== undefined) {
        // Lock the row so the delta is computed against the value we overwrite.
        const locked = variantId
          ? await tx.$queryRaw<{ stock: number }[]>`SELECT stock FROM product_variants WHERE id = ${variantId}::uuid FOR UPDATE`
          : await tx.$queryRaw<{ stock: number }[]>`SELECT stock FROM products WHERE id = ${product.id}::uuid FOR UPDATE`;
        delta = dto.setTo - Number(locked[0]?.stock ?? 0);
        if (delta === 0) throw new AppError(409, "CONFLICT", "স্টক আগে থেকেই এই পরিমাণে আছে");
      }
      const after = await this.applyDelta(tx, product.id, variantId, delta);
      if (after !== null) {
        await this.stockAlerts.onStockChanged(tx, { productId: product.id, variantId, before: after - delta, after });
      }
      if (after === null) {
        throw new AppError(409, "OUT_OF_STOCK", "স্টক শূন্যের নিচে নামানো যায় না", {
          details: {
            lines: [{ productId: product.id, variantId, requested: -delta, available: await this.currentStock(tx, product.id, variantId) }],
          },
        });
      }
      const m = await tx.inventoryMovement.create({
        data: {
          productId: product.id,
          variantId,
          reason: dto.reason as InventoryReason,
          delta,
          resultingStock: after,
          referenceType: "adjustment",
          note: dto.note,
          actorId: actor.id,
        },
      });
      await this.audit.record(
        {
          actorId: actor.id,
          action: "inventory.adjust",
          entityType: variantId ? "ProductVariant" : "Product",
          entityId: variantId ?? product.id,
          metadata: { productId: product.id, delta, resultingStock: after, reason: dto.reason },
          ...auditContext(req),
        },
        tx,
      );
      return m;
    });
    return toMovementDto(movement);
  }

  /** Every stock unit (products without variants + active variants of non-deleted products). */
  async list(q: InventoryListQueryDto): Promise<Page<InventoryRow>> {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const like = q.q ? `%${q.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
    const low = q.lowStock === true;
    const threshold = q.threshold ?? null;
    const rows = await this.prisma.$queryRaw<(InventoryRow & { total: bigint })[]>`
      WITH units AS (
        SELECT p.id::text AS "productId", NULL::text AS "variantId", p.name, p.slug, p.sku, NULL::text AS label, p.status::text AS status,
               p.stock, p.low_stock_threshold AS "lowStockThreshold"
        FROM products p
        WHERE p.deleted_at IS NULL AND NOT EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = p.id AND v.is_active)
        UNION ALL
        SELECT p.id::text, v.id::text, p.name, p.slug, v.sku, v.label, p.status::text, v.stock, p.low_stock_threshold
        FROM product_variants v JOIN products p ON p.id = v.product_id
        WHERE p.deleted_at IS NULL AND v.is_active
      )
      SELECT u.*, (u.stock <= COALESCE(${threshold}::int, u."lowStockThreshold")) AS "isLow", COUNT(*) OVER() AS total
      FROM units u
      WHERE (${like}::text IS NULL OR u.name ILIKE ${like} OR COALESCE(u.sku, '') ILIKE ${like})
        AND (${low} = false OR u.stock <= COALESCE(${threshold}::int, u."lowStockThreshold"))
      ORDER BY u.stock ASC, u.name ASC, u."variantId" ASC NULLS FIRST
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}`;
    const total = rows.length > 0 ? Number(rows[0].total) : 0;
    return {
      items: rows.map(({ total: _t, ...r }) => ({ ...r, stock: Number(r.stock), lowStockThreshold: Number(r.lowStockThreshold) })),
      total,
      page,
      pageSize,
    };
  }

  /** Low-stock units, lowest first (also usable by the admin dashboard). */
  lowStock(limit = 20, threshold?: number): Promise<Page<InventoryRow>> {
    return this.list({ lowStock: true, threshold, page: 1, pageSize: Math.min(100, Math.max(1, limit)) });
  }

  async movements(q: MovementsQueryDto) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Prisma.InventoryMovementWhereInput = {
      productId: q.productId,
      variantId: q.variantId,
      reason: q.reason,
      referenceId: q.reference,
    };
    const [total, rows] = await Promise.all([
      this.prisma.inventoryMovement.count({ where }),
      this.prisma.inventoryMovement.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          product: { select: { name: true, slug: true } },
          variant: { select: { sku: true, label: true } },
          actor: { select: { id: true, fullName: true } },
        },
      }),
    ]);
    return {
      items: rows.map((m) => ({ ...toMovementDto(m), product: m.product, variant: m.variant, actor: m.actor })),
      total,
      page,
      pageSize,
    };
  }
}

export function mergeStockLines(lines: StockLine[]): StockLine[] {
  const map = new Map<string, StockLine>();
  for (const l of lines) {
    const key = `${l.productId}:${l.variantId ?? ""}:${l.campaignId ?? ""}`;
    const existing = map.get(key);
    if (existing) existing.quantity += l.quantity;
    else map.set(key, { ...l });
  }
  return [...map.values()];
}

function outOfStock(lines: OutOfStockLine[]): AppError {
  return new AppError(409, "OUT_OF_STOCK", "দুঃখিত, কিছু পণ্যের পর্যাপ্ত স্টক নেই", { details: { lines } });
}

function toMovementDto(m: {
  id: string;
  productId: string;
  variantId: string | null;
  reason: string;
  delta: number;
  resultingStock: number;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  actorId: string | null;
  createdAt: Date;
}) {
  return {
    id: m.id,
    productId: m.productId,
    variantId: m.variantId,
    reason: m.reason,
    delta: m.delta,
    resultingStock: m.resultingStock,
    referenceType: m.referenceType,
    referenceId: m.referenceId,
    note: m.note,
    actorId: m.actorId,
    createdAt: m.createdAt,
  };
}
