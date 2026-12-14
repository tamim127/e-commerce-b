import type { Coupon } from "@/types";

/** Mock coupons. Real validation moves to the API in the backend phase. */
export const COUPONS: Coupon[] = [
  { code: "BAJAR10", type: "percent", value: 10, minSubtotal: 500, maxDiscount: 300, description: "১০% ছাড় (সর্বোচ্চ ৳৩০০)", expiresAt: "2026-12-31", isActive: true },
  { code: "GIFT200", type: "fixed", value: 200, minSubtotal: 1000, description: "৳২০০ ছাড়, ন্যূনতম ৳১০০০ অর্ডারে", expiresAt: "2026-12-31", isActive: true },
  { code: "FREESHIP", type: "delivery", value: 0, minSubtotal: 0, description: "ডেলিভারি চার্জ মওকুফ", expiresAt: "2026-12-31", isActive: true },
];
