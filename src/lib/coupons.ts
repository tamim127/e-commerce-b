import { IS_DEMO } from "@/config/app-mode";
import { COUPONS as DEMO_COUPONS } from "@/data/coupons";
import { formatPrice } from "@/lib/format";
import type { Coupon } from "@/types";

/** Sample coupons exist in demo mode only: discount rules are business decisions and must come from the backend. */
const COUPONS = IS_DEMO ? DEMO_COUPONS : [];

export type CouponResult = { ok: true; coupon: Coupon } | { ok: false; error: string };

/** Check a coupon code against the subtotal and the current date. */
export function evaluateCoupon(rawCode: string, subtotal: number, now: Date, locale: "bn" | "en" = "bn"): CouponResult {
  const en = locale === "en";
  const code = rawCode.trim().toUpperCase();
  const coupon = COUPONS.find((c) => c.code === code && c.isActive);
  if (!coupon) return { ok: false, error: en ? "This coupon is not valid" : "কুপনটি সঠিক নয়" };

  // Expiry is the end of the day in Bangladesh time (UTC+6).
  const expiresAt = new Date(`${coupon.expiresAt}T23:59:59+06:00`);
  if (now > expiresAt) return { ok: false, error: en ? "This coupon has expired" : "কুপনটির মেয়াদ শেষ হয়ে গেছে" };

  if (subtotal < coupon.minSubtotal) {
    return { ok: false, error: en ? `This coupon needs a minimum order of ${formatPrice(coupon.minSubtotal)}` : `এই কুপনে সর্বনিম্ন ${formatPrice(coupon.minSubtotal)} এর অর্ডার লাগবে` };
  }
  return { ok: true, coupon };
}

/** Money taken off the subtotal. Delivery coupons return 0 here and are handled in the delivery calculation. */
export function couponDiscount(coupon: Coupon, subtotal: number): number {
  if (coupon.type === "percent") {
    const raw = Math.floor((subtotal * coupon.value) / 100);
    return Math.min(raw, coupon.maxDiscount ?? raw, subtotal);
  }
  if (coupon.type === "fixed") return Math.min(coupon.value, subtotal);
  return 0;
}
