import { describe, expect, it } from "vitest";
import { couponDiscount, evaluateCoupon } from "@/lib/coupons";

const NOW = new Date("2026-12-14T12:00:00+06:00");

describe("evaluateCoupon", () => {
  it("accepts a valid code regardless of case and surrounding spaces", () => {
    const result = evaluateCoupon("  bajar10 ", 600, NOW);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.coupon.code).toBe("BAJAR10");
  });

  it("rejects an unknown code", () => {
    expect(evaluateCoupon("NOPE", 600, NOW).ok).toBe(false);
  });

  it("rejects a subtotal below the coupon minimum", () => {
    const result = evaluateCoupon("BAJAR10", 400, NOW);
    expect(result.ok).toBe(false);
  });

  it("rejects an expired coupon after the end of the expiry day", () => {
    const result = evaluateCoupon("BAJAR10", 600, new Date("2027-01-02T00:00:00+06:00"));
    expect(result).toEqual({ ok: false, error: "কুপনটির মেয়াদ শেষ হয়ে গেছে" });
  });
});

describe("couponDiscount", () => {
  it("applies the percentage and caps it at maxDiscount", () => {
    const coupon = evaluateCoupon("BAJAR10", 5000, NOW);
    if (!coupon.ok) throw new Error("expected valid coupon");
    expect(couponDiscount(coupon.coupon, 5000)).toBe(300);
    expect(couponDiscount(coupon.coupon, 1000)).toBe(100);
  });

  it("never discounts more than the subtotal for fixed coupons", () => {
    const coupon = evaluateCoupon("GIFT200", 1000, NOW);
    if (!coupon.ok) throw new Error("expected valid coupon");
    expect(couponDiscount(coupon.coupon, 1000)).toBe(200);
  });

  it("gives no money discount for delivery coupons", () => {
    const coupon = evaluateCoupon("FREESHIP", 800, NOW);
    if (!coupon.ok) throw new Error("expected valid coupon");
    expect(couponDiscount(coupon.coupon, 800)).toBe(0);
  });
});
