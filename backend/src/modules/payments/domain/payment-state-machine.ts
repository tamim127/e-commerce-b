/**
 * Payment lifecycle (engineering/API_CONTRACTS.md).
 *
 *   PENDING -> AUTHORIZED -> PAID
 *   PENDING -> PAID
 *   PENDING | AUTHORIZED -> FAILED -> PENDING (retry re-initiates)
 *   PENDING | AUTHORIZED | FAILED -> CANCELLED (order cancelled before money moved)
 *   PAID -> PARTIALLY_REFUNDED -> REFUNDED
 *   PAID -> REFUNDED
 *
 * PAID (and AUTHORIZED) are only reachable from a verified provider signal: a signature-checked
 * webhook or a server-side status fetch. Browser redirects never change payment state.
 */
export const PAYMENT_STATUSES = ["PENDING", "AUTHORIZED", "PAID", "FAILED", "CANCELLED", "PARTIALLY_REFUNDED", "REFUNDED"] as const;

export type PaymentStatusValue = (typeof PAYMENT_STATUSES)[number];

const PAYMENT_TRANSITIONS: Readonly<Record<PaymentStatusValue, readonly PaymentStatusValue[]>> = {
  PENDING: ["AUTHORIZED", "PAID", "FAILED", "CANCELLED"],
  AUTHORIZED: ["PAID", "FAILED", "CANCELLED"],
  PAID: ["PARTIALLY_REFUNDED", "REFUNDED"],
  FAILED: ["PENDING", "CANCELLED"],
  CANCELLED: [],
  PARTIALLY_REFUNDED: ["PARTIALLY_REFUNDED", "REFUNDED"],
  REFUNDED: [],
};

/** Transitions that may only be caused by a verified provider signal (webhook or status fetch). */
const VERIFIED_ONLY: ReadonlySet<PaymentStatusValue> = new Set(["AUTHORIZED", "PAID"]);

export type PaymentTransitionSource = "WEBHOOK" | "STATUS_FETCH" | "SYSTEM" | "ADMIN" | "COD_COLLECTION" | "MANUAL_VERIFY";

export function isPaymentStatus(value: unknown): value is PaymentStatusValue {
  return typeof value === "string" && (PAYMENT_STATUSES as readonly string[]).includes(value);
}

export function canTransitionPayment(from: PaymentStatusValue, to: PaymentStatusValue): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

/**
 * Whether `source` is allowed to move a payment into `to`.
 * - AUTHORIZED/PAID: only WEBHOOK or STATUS_FETCH (verified provider data), or COD_COLLECTION
 *   (staff records cash collected on delivery for a COD order), or MANUAL_VERIFY (staff confirmed a manual wallet
 *   "send money" payment in the wallet app).
 * - Everything else: any server-side source.
 */
export function sourceMayApply(to: PaymentStatusValue, source: PaymentTransitionSource): boolean {
  if (!VERIFIED_ONLY.has(to)) return true;
  return source === "WEBHOOK" || source === "STATUS_FETCH" || source === "COD_COLLECTION" || source === "MANUAL_VERIFY";
}

export function isPaidLike(status: PaymentStatusValue): boolean {
  return status === "PAID" || status === "PARTIALLY_REFUNDED";
}

/** Status after refunding `refundPaisa` given the already refunded and paid amounts. */
export function statusAfterRefund(paidPaisa: number, alreadyRefundedPaisa: number, refundPaisa: number): PaymentStatusValue {
  const total = alreadyRefundedPaisa + refundPaisa;
  if (refundPaisa <= 0 || total > paidPaisa) throw new RangeError("refund amount out of range");
  return total === paidPaisa ? "REFUNDED" : "PARTIALLY_REFUNDED";
}
