import { couponDiscountPaisa, evaluateCouponRules, normalizeCouponCode, type CouponRecord } from "./coupon-rules";

const now = new Date("2026-12-23T10:00:00Z");
const coupon = (over: Partial<CouponRecord> = {}): CouponRecord => ({
  id: "k1",
  code: "SAVE10",
  description: "",
  type: "PERCENT",
  value: 10,
  minSubtotalPaisa: 0,
  maxDiscountPaisa: null,
  startsAt: null,
  endsAt: null,
  usageLimit: null,
  perUserLimit: null,
  usedCount: 0,
  isActive: true,
  ...over,
});
const ctx = { subtotalPaisa: 200_000, now, userId: "u1", userRedemptions: 0 };

describe("coupon rules", () => {
  it("normalises codes", () => expect(normalizeCouponCode("  save10 ")).toBe("SAVE10"));

  it("computes PERCENT with floor and max cap", () => {
    expect(couponDiscountPaisa(coupon({ value: 15 }), 99_999)).toBe(14_999);
    expect(couponDiscountPaisa(coupon({ value: 50, maxDiscountPaisa: 30_000 }), 200_000)).toBe(30_000);
  });

  it("computes FIXED capped at subtotal, FREE_SHIPPING as 0", () => {
    expect(couponDiscountPaisa(coupon({ type: "FIXED", value: 50_000 }), 30_000)).toBe(30_000);
    expect(couponDiscountPaisa(coupon({ type: "FREE_SHIPPING", value: 0 }), 30_000)).toBe(0);
  });

  it("accepts a valid coupon", () => {
    const r = evaluateCouponRules(coupon(), ctx);
    expect(r).toMatchObject({ ok: true, discountPaisa: 20_000, freeShipping: false });
    expect(evaluateCouponRules(coupon({ type: "FREE_SHIPPING" }), ctx)).toMatchObject({ ok: true, discountPaisa: 0, freeShipping: true });
  });

  it.each([
    ["NOT_FOUND", null, ctx],
    ["INACTIVE", coupon({ isActive: false }), ctx],
    ["NOT_STARTED", coupon({ startsAt: new Date("2026-12-24T00:00:00Z") }), ctx],
    ["EXPIRED", coupon({ endsAt: now }), ctx],
    ["USAGE_LIMIT_REACHED", coupon({ usageLimit: 5, usedCount: 5 }), ctx],
    ["LOGIN_REQUIRED", coupon({ perUserLimit: 1 }), { ...ctx, userId: null }],
    ["USER_LIMIT_REACHED", coupon({ perUserLimit: 1 }), { ...ctx, userRedemptions: 1 }],
    ["EMPTY_CART", coupon(), { ...ctx, subtotalPaisa: 0 }],
    ["MIN_SUBTOTAL", coupon({ minSubtotalPaisa: 300_000 }), ctx],
  ] as const)("rejects %s", (reason, c, context) => {
    const r = evaluateCouponRules(c, context);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe(reason);
      expect(r.message.length).toBeGreaterThan(0);
    }
  });

  it("mentions the minimum in Taka", () => {
    const r = evaluateCouponRules(coupon({ minSubtotalPaisa: 300_000 }), ctx);
    expect(!r.ok && r.message).toContain("৳3,000");
  });

  it("accepts the subtotal exactly at the minimum and before the end instant", () => {
    expect(evaluateCouponRules(coupon({ minSubtotalPaisa: 200_000, endsAt: new Date(now.getTime() + 1) }), ctx).ok).toBe(true);
  });
});
