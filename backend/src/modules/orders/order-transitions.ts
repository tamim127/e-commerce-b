import { HttpStatus } from "@nestjs/common";
import { AppError } from "../../common/contracts";
import type { OrderStatus, Prisma } from "../../generated/prisma/client";
import { canTransitionOrder, ORDER_STATUS_LABELS_BN, type OrderStatusValue } from "./domain/order-state-machine";

type Tx = Prisma.TransactionClient;

export const invalidTransition = (from: string, to: string) =>
  new AppError(HttpStatus.CONFLICT, "INVALID_STATUS_TRANSITION", "অর্ডারের বর্তমান অবস্থা থেকে এই পরিবর্তন করা যায় না।", {
    details: { from, to },
  });

/** Timestamp column to stamp when entering a status. */
function stampFor(to: OrderStatusValue, at: Date): Prisma.OrderUpdateManyMutationInput {
  switch (to) {
    case "CONFIRMED":
      return { confirmedAt: at };
    case "SHIPPED":
      return { shippedAt: at };
    case "DELIVERED":
      return { deliveredAt: at };
    case "CANCELLED":
      return { cancelledAt: at };
    default:
      return {};
  }
}

/**
 * Moves an order `from -> to` if the state machine allows it, with an optimistic guard on the
 * current status (a concurrent change makes this throw 409 instead of overwriting), and appends
 * an OrderStatusHistory row. Call inside a transaction.
 */
export async function transitionOrder(
  tx: Tx,
  order: { id: string; status: OrderStatus },
  to: OrderStatusValue,
  opts: { actorId?: string | null; note?: string | null; extra?: Prisma.OrderUpdateManyMutationInput; at?: Date } = {},
): Promise<void> {
  const from = order.status as OrderStatusValue;
  if (!canTransitionOrder(from, to)) throw invalidTransition(from, to);
  const at = opts.at ?? new Date();
  const { count } = await tx.order.updateMany({
    where: { id: order.id, status: from },
    data: { status: to, ...stampFor(to, at), ...(opts.extra ?? {}) },
  });
  if (count !== 1) {
    throw new AppError(HttpStatus.CONFLICT, "CONFLICT", "অর্ডারটি এইমাত্র অন্য কেউ পরিবর্তন করেছেন। পাতাটি রিফ্রেশ করুন।", {
      details: { from, to },
    });
  }
  await tx.orderStatusHistory.create({
    data: {
      orderId: order.id,
      fromStatus: from,
      toStatus: to,
      note: opts.note ?? ORDER_STATUS_LABELS_BN[to],
      actorId: opts.actorId ?? null,
      createdAt: at,
    },
  });
}

/** Row-locks an order for the rest of the transaction (serialises cancel / webhook / admin changes). */
export async function lockOrder(tx: Tx, orderId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
}

export async function lockPayment(tx: Tx, paymentId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM payments WHERE id = ${paymentId}::uuid FOR UPDATE`;
}
