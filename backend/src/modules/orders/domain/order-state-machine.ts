/**
 * Order lifecycle (engineering/API_CONTRACTS.md, "Order and payment state machines").
 *
 *   PENDING_PAYMENT -> CONFIRMED -> PROCESSING -> SHIPPED -> DELIVERED -> RETURNED (admin)
 *   PENDING_PAYMENT | CONFIRMED | PROCESSING -> CANCELLED
 *
 * COD orders start at CONFIRMED (payment collected on delivery). Prepaid orders start at
 * PENDING_PAYMENT and move to CONFIRMED only when the payment becomes PAID from a verified
 * provider signal (webhook or server-side status fetch).
 */
export const ORDER_STATUSES = ["PENDING_PAYMENT", "CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED", "CANCELLED", "RETURNED"] as const;

export type OrderStatusValue = (typeof ORDER_STATUSES)[number];

const ORDER_TRANSITIONS: Readonly<Record<OrderStatusValue, readonly OrderStatusValue[]>> = {
  PENDING_PAYMENT: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["PROCESSING", "CANCELLED"],
  PROCESSING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: [],
  RETURNED: [],
};

/** Statuses from which stock has been handed to the courier; cancelling is no longer possible. */
const CANCELLABLE: ReadonlySet<OrderStatusValue> = new Set(["PENDING_PAYMENT", "CONFIRMED", "PROCESSING"]);

export function isOrderStatus(value: unknown): value is OrderStatusValue {
  return typeof value === "string" && (ORDER_STATUSES as readonly string[]).includes(value);
}

export function allowedOrderTransitions(from: OrderStatusValue): readonly OrderStatusValue[] {
  return ORDER_TRANSITIONS[from];
}

export function canTransitionOrder(from: OrderStatusValue, to: OrderStatusValue): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

/** A customer (or staff) may cancel only before the order is SHIPPED. */
export function isOrderCancellable(status: OrderStatusValue): boolean {
  return CANCELLABLE.has(status);
}

/** Customers may cancel only before processing starts (feature #17); staff may also cancel PROCESSING orders. */
const CUSTOMER_CANCELLABLE: ReadonlySet<OrderStatusValue> = new Set(["PENDING_PAYMENT", "CONFIRMED"]);

export function isOrderCancellableByCustomer(status: OrderStatusValue): boolean {
  return CUSTOMER_CANCELLABLE.has(status);
}

export function isTerminalOrderStatus(status: OrderStatusValue): boolean {
  return ORDER_TRANSITIONS[status].length === 0;
}

/** Initial status for a new order: COD is confirmed immediately, everything else waits for payment. */
export function initialOrderStatus(paymentProvider: string): OrderStatusValue {
  return paymentProvider === "COD" ? "CONFIRMED" : "PENDING_PAYMENT";
}

/** Bengali labels used in status history notes and the tracking view (match src/lib/orders.ts). */
export const ORDER_STATUS_LABELS_BN: Readonly<Record<OrderStatusValue, string>> = {
  PENDING_PAYMENT: "পেমেন্টের অপেক্ষায়",
  CONFIRMED: "নিশ্চিত হয়েছে",
  PROCESSING: "প্রস্তুত হচ্ছে",
  SHIPPED: "পথে আছে",
  DELIVERED: "পৌঁছে গেছে",
  CANCELLED: "বাতিল",
  RETURNED: "ফেরত এসেছে",
};
