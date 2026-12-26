import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { AppError } from "../../common/contracts";
import { Prisma, type OrderStatus, type PaymentStatus } from "../../generated/prisma/client";
import { PrismaService } from "../../prisma/prisma.service";
import { AuditService, auditContext } from "../audit/audit.service";
import { paisaToTaka, toPaisa } from "../checkout/domain/totals";
import { COMMERCE_PORT, type CommercePort } from "../checkout/ports";
import { PaymentsService } from "../payments/payments.service";
import { allowedOrderTransitions, canTransitionOrder, type OrderStatusValue } from "./domain/order-state-machine";
import { normalizeOrderNumber } from "./domain/order-number";
import { LOOKUP_PATTERN, orderNotFound } from "./order-access";
import { invalidTransition, lockOrder, transitionOrder } from "./order-transitions";
import { OrderRiskService, type RiskFlag, type RiskOrderInput } from "./order-risk";
import { orderInclude, toAdminOrderView, type AdminOrderView } from "./order-view";
import { OrdersService } from "./orders.service";

export interface AdminOrderListQuery {
  page: number;
  pageSize: number;
  status?: OrderStatus;
  paymentStatus?: PaymentStatus;
  /** Only orders with a send-money proof waiting for staff. */
  proof?: "SUBMITTED";
  q?: string;
  from?: Date;
  to?: Date;
  sort?: "placedAt" | "-placedAt" | "grandTotal" | "-grandTotal";
}

@Injectable()
export class OrdersAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly payments: PaymentsService,
    private readonly audit: AuditService,
    @Inject(COMMERCE_PORT) private readonly commerce: CommercePort,
    private readonly risk: OrderRiskService,
  ) {}

  private static riskInput(o: {
    id: string;
    customerPhone: string;
    userId: string | null;
    placedAt: Date;
    grandTotal: { toString(): string };
    shippingMethod: { requiresAddress: boolean } | null;
    addresses: Array<{ type: string; division: string; district: string; upazila: string; addressLine: string }>;
  }): RiskOrderInput {
    const a = o.addresses.find((x) => x.type === "SHIPPING") ?? null;
    return {
      id: o.id,
      customerPhone: o.customerPhone,
      userId: o.userId,
      placedAt: o.placedAt,
      grandTotalPaisa: toPaisa(o.grandTotal),
      requiresAddress: o.shippingMethod?.requiresAddress ?? true,
      shippingAddress: a ? { division: a.division, district: a.district, upazila: a.upazila, addressLine: a.addressLine } : null,
    };
  }

  async list(q: AdminOrderListQuery) {
    const term = q.q?.trim();
    const where: Prisma.OrderWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.paymentStatus ? { paymentStatus: q.paymentStatus } : {}),
      ...(q.proof ? { paymentProofs: { some: { status: q.proof } } } : {}),
      ...(q.from || q.to ? { placedAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } : {}),
      ...(term
        ? {
            OR: [
              { orderNumber: { contains: term.toUpperCase() } },
              { customerName: { contains: term, mode: "insensitive" } },
              { customerEmail: { contains: term.toLowerCase() } },
              { customerPhone: { contains: term.replace(/\D/g, "") || term } },
            ],
          }
        : {}),
    };
    const sort = q.sort ?? "-placedAt";
    const orderBy = { [sort.replace(/^-/, "")]: sort.startsWith("-") ? "desc" : "asc" } as Prisma.OrderOrderByWithRelationInput;
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        orderBy,
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          _count: { select: { items: true } },
          shippingMethod: { select: { requiresAddress: true } },
          addresses: {
            where: { type: "SHIPPING" },
            select: { type: true, division: true, district: true, upazila: true, addressLine: true },
          },
        },
      }),
      this.prisma.order.count({ where }),
    ]);
    // #19: one batch for the whole page (fixed number of queries, no N+1).
    const flags = await this.risk.flagsFor(rows.map((o) => OrdersAdminService.riskInput(o)));
    return {
      items: rows.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentProvider: o.paymentProvider,
        customerName: o.customerName,
        customerEmail: o.customerEmail,
        customerPhone: o.customerPhone,
        isGuest: o.userId === null,
        itemCount: o._count.items,
        total: paisaToTaka(toPaisa(o.grandTotal)),
        shippingMethod: o.shippingMethodName,
        placedAt: o.placedAt.toISOString(),
        allowedTransitions: allowedOrderTransitions(o.status as OrderStatusValue),
        riskFlags: flags.get(o.id) ?? [],
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  private async byNumber(orderNumber: string) {
    const n = normalizeOrderNumber(orderNumber);
    if (!LOOKUP_PATTERN.test(n)) throw orderNotFound();
    const row = await this.prisma.order.findUnique({ where: { orderNumber: n }, include: orderInclude });
    if (!row) throw orderNotFound();
    return row;
  }

  async detail(orderNumber: string): Promise<AdminOrderView & { allowedTransitions: readonly string[]; riskFlags: RiskFlag[] }> {
    const row = await this.byNumber(orderNumber);
    const method = row.shippingMethodId
      ? await this.prisma.shippingMethod.findUnique({ where: { id: row.shippingMethodId }, select: { requiresAddress: true } })
      : null;
    const flags = await this.risk.flagsFor([OrdersAdminService.riskInput({ ...row, shippingMethod: method })]);
    return {
      ...toAdminOrderView(row),
      allowedTransitions: allowedOrderTransitions(row.status as OrderStatusValue),
      riskFlags: flags.get(row.id) ?? [],
    };
  }

  /**
   * Staff status change through the state machine, with history + audit.
   * - CANCELLED goes through the full cancel flow (restock, coupon release, refund).
   * - PENDING_PAYMENT -> CONFIRMED is refused: only a verified payment confirms a prepaid order.
   * - DELIVERED on a COD order records the cash as collected (payment PAID, source COD_COLLECTION).
   * - RETURNED restocks only when `restock: true` (condition of returned goods is a staff decision).
   */
  async changeStatus(orderNumber: string, to: OrderStatusValue, note: string | undefined, restock: boolean, actorId: string, req: Request) {
    const row = await this.byNumber(orderNumber);
    if (to === "CANCELLED") {
      const cancelled = await this.orders.cancel(row.id, { actorId, reason: note ?? "স্টাফ বাতিল করেছেন", byStaff: true });
      return this.detail(cancelled.orderNumber);
    }
    await this.prisma.$transaction(
      async (tx) => {
        await lockOrder(tx, row.id);
        const order = await tx.order.findUniqueOrThrow({
          where: { id: row.id },
          include: { items: true, payments: { orderBy: { createdAt: "desc" } } },
        });
        const from = order.status as OrderStatusValue;
        if (!canTransitionOrder(from, to)) throw invalidTransition(from, to);
        if (from === "PENDING_PAYMENT" && to === "CONFIRMED") {
          throw new AppError(HttpStatus.CONFLICT, "PAYMENT_REQUIRED", "পেমেন্ট যাচাই না হওয়া পর্যন্ত অর্ডার নিশ্চিত করা যাবে না।", {
            details: { from, to },
          });
        }
        await transitionOrder(tx, order, to, { actorId, note: note ?? null });
        let paymentNote: string | undefined;
        if (to === "DELIVERED" && order.paymentProvider === "COD") {
          const p = order.payments.find((x) => x.status === "PENDING");
          if (p) {
            const r = await this.payments.applyProviderStatus(tx, p.id, "PAID", "COD_COLLECTION", undefined, actorId);
            paymentNote = r.changed ? "COD_COLLECTED" : r.note;
          }
        }
        if (to === "RETURNED" && restock) {
          await this.commerce.restockForOrder(
            tx,
            order.items
              .filter((i) => i.productId)
              .map((i) => ({ productId: i.productId as string, variantId: i.variantId, quantity: i.quantity })),
            { id: order.orderNumber, actorId, reason: "RETURN" },
          );
        }
        await this.audit.record(
          {
            actorId,
            action: "order.status_change",
            entityType: "Order",
            entityId: order.id,
            metadata: {
              orderNumber: order.orderNumber,
              from,
              to,
              note: note ?? null,
              ...(to === "RETURNED" ? { restock } : {}),
              ...(paymentNote ? { payment: paymentNote } : {}),
            },
            ...auditContext(req),
          },
          tx,
        );
      },
      { timeout: 20_000, maxWait: 10_000 },
    );
    return this.detail(row.orderNumber);
  }

  async cancel(orderNumber: string, reason: string | undefined, actorId: string, req: Request) {
    const row = await this.byNumber(orderNumber);
    await this.orders.cancel(row.id, { actorId, reason: reason ?? "স্টাফ বাতিল করেছেন", byStaff: true });
    await this.audit.record({
      actorId,
      action: "order.cancel_request",
      entityType: "Order",
      entityId: row.id,
      metadata: { orderNumber: row.orderNumber },
      ...auditContext(req),
    });
    return this.detail(row.orderNumber);
  }

  /** Refund (partial or full). Amount validated against paid minus refunded/pending; provider refund after commit. */
  async refund(orderNumber: string, input: { amount: number; reason: string; paymentId?: string }, actorId: string, req: Request) {
    const row = await this.byNumber(orderNumber);
    const payment = input.paymentId
      ? row.payments.find((p) => p.id === input.paymentId)
      : row.payments.find((p) => p.status === "PAID" || p.status === "PARTIALLY_REFUNDED");
    if (!payment) {
      throw new AppError(HttpStatus.UNPROCESSABLE_ENTITY, "REFUND_INVALID", "এই অর্ডারে ফেরতযোগ্য কোনো পরিশোধিত পেমেন্ট নেই।", {
        fieldErrors: { paymentId: "no refundable payment" },
      });
    }
    const refund = await this.prisma.$transaction(async (tx) => {
      const r = await this.payments.createRefund(tx, {
        orderId: row.id,
        paymentId: payment.id,
        amountPaisa: toPaisa(input.amount),
        reason: input.reason,
        actorId,
      });
      await this.audit.record(
        {
          actorId,
          action: "order.refund",
          entityType: "Order",
          entityId: row.id,
          metadata: {
            orderNumber: row.orderNumber,
            refundId: r.id,
            paymentId: payment.id,
            amount: input.amount,
            provider: payment.provider,
            manual: payment.provider === "COD",
          },
          ...auditContext(req),
        },
        tx,
      );
      return r;
    });
    if (refund.status === "PENDING") await this.payments.executeRefund(refund.id);
    return this.detail(row.orderNumber);
  }
}
