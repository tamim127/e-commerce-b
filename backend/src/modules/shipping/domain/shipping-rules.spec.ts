import { evaluateShipping, pickRule, type ShippingMethodRule, type ShippingRateRule } from "./shipping-rules";

describe("shipping rules", () => {
  // Mirrors the storefront assumptions (src/lib/checkout.ts), which are UNCONFIRMED seed data.
  const standard: ShippingMethodRule = {
    id: "s",
    code: "standard",
    isActive: true,
    baseRatePaisa: 6000,
    freeShippingThresholdPaisa: 150000,
  };
  const express: ShippingMethodRule = { id: "e", code: "express", isActive: true, baseRatePaisa: 15000, freeShippingThresholdPaisa: null };
  const pickup: ShippingMethodRule = { id: "p", code: "pickup", isActive: true, baseRatePaisa: 0 };
  const rule = (r: Partial<ShippingRateRule> & { ratePaisa: number }): ShippingRateRule => ({
    minSubtotalPaisa: 0,
    priority: 0,
    isActive: true,
    ...r,
  });

  it("matches the storefront behaviour", () => {
    expect(evaluateShipping(standard, { subtotalPaisa: 100000 }).feePaisa).toBe(6000);
    expect(evaluateShipping(standard, { subtotalPaisa: 150000 })).toMatchObject({ feePaisa: 0, listFeePaisa: 6000, waivedBy: "THRESHOLD" });
    expect(evaluateShipping(express, { subtotalPaisa: 900000 }).feePaisa).toBe(15000);
    expect(evaluateShipping(pickup, { subtotalPaisa: 100 })).toMatchObject({ feePaisa: 0, waivedBy: "FREE_METHOD" });
    expect(evaluateShipping(standard, { subtotalPaisa: 0 })).toMatchObject({ feePaisa: 0, waivedBy: "EMPTY_CART" });
  });

  it("free-shipping coupons waive any method", () => {
    expect(evaluateShipping(express, { subtotalPaisa: 1000, freeShippingCoupon: true })).toMatchObject({ feePaisa: 0, waivedBy: "COUPON" });
  });

  it("picks the highest-priority, then most specific, matching rule", () => {
    const rules = [
      rule({ id: "any", ratePaisa: 1000 }),
      rule({ id: "dhaka", division: "Dhaka", ratePaisa: 2000 }),
      rule({ id: "gazipur", division: "Dhaka", district: "Gazipur", ratePaisa: 3000 }),
      rule({ id: "inactive", division: "Khulna", ratePaisa: 1, isActive: false, priority: 99 }),
    ];
    expect(pickRule(rules, { subtotalPaisa: 1, division: "Khulna" })?.id).toBe("any");
    expect(pickRule(rules, { subtotalPaisa: 1, division: "dhaka" })?.id).toBe("dhaka");
    expect(pickRule(rules, { subtotalPaisa: 1, division: "Dhaka", district: "Gazipur" })?.id).toBe("gazipur");
    expect(
      pickRule([...rules, rule({ id: "prio", ratePaisa: 7, priority: 5 })], { subtotalPaisa: 1, division: "Dhaka", district: "Gazipur" })
        ?.id,
    ).toBe("prio");
    expect(pickRule([rule({ division: "Dhaka", ratePaisa: 5 })], { subtotalPaisa: 1, division: "Sylhet" })).toBeUndefined();
    expect(evaluateShipping({ ...standard, rules }, { subtotalPaisa: 60000, division: "Dhaka" })).toMatchObject({
      feePaisa: 2000,
      ruleId: "dhaka",
    });
  });

  it("honours subtotal ranges [min, max)", () => {
    const rules = [
      rule({ id: "small", ratePaisa: 8000, maxSubtotalPaisa: 50000 }),
      rule({ id: "big", ratePaisa: 4000, minSubtotalPaisa: 50000 }),
    ];
    expect(pickRule(rules, { subtotalPaisa: 49999 })?.id).toBe("small");
    expect(pickRule(rules, { subtotalPaisa: 50000 })?.id).toBe("big");
  });

  it("rejects invalid configured fees", () => {
    expect(() => evaluateShipping({ ...standard, baseRatePaisa: -5 }, { subtotalPaisa: 10 })).toThrow(RangeError);
  });
});
