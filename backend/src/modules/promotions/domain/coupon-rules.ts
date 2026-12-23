/*
 * Coupon evaluation rules (pure). Amounts in integer paisa; PERCENT coupons carry the percentage (e.g. 10) in `value`.
 */

export type CouponKind = "PERCENT" | "FIXED" | "FREE_SHIPPING";

export interface CouponRecord {
  id: string;
  code: string;
  description: string;
  type: CouponKind;
  /** PERCENT: whole/decimal percentage 0..100. FIXED: paisa. FREE_SHIPPING: ignored. */
  value: number;
  minSubtotalPaisa: number;
  maxDiscountPaisa: number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  isActive: boolean;
  /** Only valid when the customer has no earlier (non-cancelled) order. */
  firstOrderOnly?: boolean;
}

export interface CouponContext {
  subtotalPaisa: number;
  now: Date;
  /** null when the shopper is a guest. */
  userId: string | null;
  /** Redemptions of this coupon by this user (0 for guests). */
  userRedemptions: number;
  /**
   * Earlier non-cancelled orders of this customer (account, email or phone). Unknown for guests before checkout
   * (0); POST /orders re-checks it by the order's email and phone (CouponService.redeem).
   */
  priorOrders?: number;
}

export type CouponRejection =
  | "NOT_FOUND"
  | "INACTIVE"
  | "NOT_STARTED"
  | "EXPIRED"
  | "USAGE_LIMIT_REACHED"
  | "LOGIN_REQUIRED"
  | "USER_LIMIT_REACHED"
  | "FIRST_ORDER_ONLY"
  | "MIN_SUBTOTAL"
  | "EMPTY_CART";

export type CouponEvaluation =
  | { ok: true; coupon: CouponRecord; discountPaisa: number; freeShipping: boolean }
  | { ok: false; reason: CouponRejection; message: string; coupon?: CouponRecord };

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function taka(paisa: number): string {
  return `৳${(paisa / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

const MESSAGES: Record<CouponRejection, string> = {
  NOT_FOUND: "কুপনটি সঠিক নয়",
  INACTIVE: "কুপনটি এখন সক্রিয় নয়",
  NOT_STARTED: "কুপনটি এখনো চালু হয়নি",
  EXPIRED: "কুপনটির মেয়াদ শেষ হয়ে গেছে",
  USAGE_LIMIT_REACHED: "কুপনটির ব্যবহারসীমা শেষ হয়ে গেছে",
  LOGIN_REQUIRED: "এই কুপন ব্যবহার করতে লগইন করুন",
  USER_LIMIT_REACHED: "আপনি এই কুপনটি সর্বোচ্চ সংখ্যক বার ব্যবহার করেছেন",
  FIRST_ORDER_ONLY: "এই কুপনটি শুধু প্রথম অর্ডারে ব্যবহার করা যাবে",
  MIN_SUBTOTAL: "",
  EMPTY_CART: "কুপন ব্যবহার করতে কার্টে পণ্য যোগ করুন",
};

function reject(reason: CouponRejection, coupon?: CouponRecord): CouponEvaluation {
  const message =
    reason === "MIN_SUBTOTAL" && coupon ? `এই কুপনে সর্বনিম্ন ${taka(coupon.minSubtotalPaisa)} এর অর্ডার লাগবে` : MESSAGES[reason];
  return { ok: false, reason, message, coupon };
}

/** Discount taken off the subtotal (FREE_SHIPPING returns 0; checkout zeroes the shipping fee instead). */
export function couponDiscountPaisa(coupon: Pick<CouponRecord, "type" | "value" | "maxDiscountPaisa">, subtotalPaisa: number): number {
  if (subtotalPaisa <= 0) return 0;
  let discount = 0;
  if (coupon.type === "PERCENT") {
    const pct = Math.min(100, Math.max(0, coupon.value));
    discount = Math.floor((subtotalPaisa * pct) / 100);
    if (coupon.maxDiscountPaisa !== null) discount = Math.min(discount, coupon.maxDiscountPaisa);
  } else if (coupon.type === "FIXED") {
    discount = coupon.value;
    if (coupon.maxDiscountPaisa !== null) discount = Math.min(discount, coupon.maxDiscountPaisa);
  }
  return Math.max(0, Math.min(discount, subtotalPaisa));
}

/** Message for a rejection reason (used by the coupon wallet). */
export function couponRejectionMessage(reason: CouponRejection, coupon?: CouponRecord): string {
  return (reject(reason, coupon) as { message: string }).message;
}

export function evaluateCouponRules(coupon: CouponRecord | null, ctx: CouponContext): CouponEvaluation {
  if (!coupon) return reject("NOT_FOUND");
  if (!coupon.isActive) return reject("INACTIVE", coupon);
  const t = ctx.now.getTime();
  if (coupon.startsAt && t < coupon.startsAt.getTime()) return reject("NOT_STARTED", coupon);
  if (coupon.endsAt && t >= coupon.endsAt.getTime()) return reject("EXPIRED", coupon);
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) return reject("USAGE_LIMIT_REACHED", coupon);
  if (coupon.perUserLimit !== null) {
    if (!ctx.userId) return reject("LOGIN_REQUIRED", coupon);
    if (ctx.userRedemptions >= coupon.perUserLimit) return reject("USER_LIMIT_REACHED", coupon);
  }
  if (coupon.firstOrderOnly && (ctx.priorOrders ?? 0) > 0) return reject("FIRST_ORDER_ONLY", coupon);
  if (ctx.subtotalPaisa <= 0) return reject("EMPTY_CART", coupon);
  if (ctx.subtotalPaisa < coupon.minSubtotalPaisa) return reject("MIN_SUBTOTAL", coupon);
  return {
    ok: true,
    coupon,
    discountPaisa: couponDiscountPaisa(coupon, ctx.subtotalPaisa),
    freeShipping: coupon.type === "FREE_SHIPPING",
  };
}
