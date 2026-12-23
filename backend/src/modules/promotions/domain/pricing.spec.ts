import { effectiveUnitPrice, rulePrice, type SaleRule } from "./pricing";

const at = new Date("2026-12-23T10:00:00Z");
const rule = (over: Partial<SaleRule>): SaleRule => ({
  campaignId: "c1",
  productId: "p1",
  variantId: null,
  salePricePaisa: null,
  discountPercent: null,
  startsAt: new Date("2026-12-23T00:00:00Z"),
  endsAt: new Date("2026-12-24T00:00:00Z"),
  isActive: true,
  ...over,
});
const input = { productId: "p1", variantId: null, listPricePaisa: 100_000, compareAtPricePaisa: null };

describe("pricing.effectiveUnitPrice", () => {
  it("returns list price when no rule applies", () => {
    expect(effectiveUnitPrice(input, [], at)).toEqual({
      unitPrice: 100_000,
      listPrice: 100_000,
      compareAtPrice: null,
      campaignId: null,
      saleEndsAt: null,
    });
  });

  it("keeps a higher compare-at price but ignores a bogus one", () => {
    expect(effectiveUnitPrice({ ...input, compareAtPricePaisa: 120_000 }, [], at).compareAtPrice).toBe(120_000);
    expect(effectiveUnitPrice({ ...input, compareAtPricePaisa: 90_000 }, [], at).compareAtPrice).toBeNull();
  });

  it("applies an active fixed sale price and shows the list price struck through", () => {
    const r = effectiveUnitPrice(input, [rule({ salePricePaisa: 80_000 })], at);
    expect(r.unitPrice).toBe(80_000);
    expect(r.compareAtPrice).toBe(100_000);
    expect(r.campaignId).toBe("c1");
    expect(r.saleEndsAt?.toISOString()).toBe("2026-12-24T00:00:00.000Z");
  });

  it("applies a percentage rounded to the paisa", () => {
    expect(effectiveUnitPrice({ ...input, listPricePaisa: 99_999 }, [rule({ discountPercent: 15 })], at).unitPrice).toBe(84_999);
  });

  it("ignores rules outside the window, inactive, or for other products", () => {
    const rules = [
      rule({ salePricePaisa: 1, startsAt: new Date("2026-12-23T11:00:00Z") }),
      rule({ salePricePaisa: 1, endsAt: at }),
      rule({ salePricePaisa: 1, isActive: false }),
      rule({ salePricePaisa: 1, productId: "p2" }),
      rule({ salePricePaisa: 1, stockLimit: 10, soldCount: 10 }),
    ];
    expect(effectiveUnitPrice(input, rules, at).unitPrice).toBe(100_000);
  });

  it("prefers a variant-specific rule over a product-wide one", () => {
    const rules = [rule({ salePricePaisa: 50_000 }), rule({ variantId: "v1", salePricePaisa: 70_000, campaignId: "c2" })];
    const r = effectiveUnitPrice({ ...input, variantId: "v1" }, rules, at);
    expect(r.unitPrice).toBe(70_000);
    expect(r.campaignId).toBe("c2");
    expect(effectiveUnitPrice({ ...input, variantId: "v2" }, rules, at).unitPrice).toBe(50_000);
  });

  it("never raises the price above list and picks the lowest among equals", () => {
    expect(effectiveUnitPrice(input, [rule({ salePricePaisa: 150_000 })], at).unitPrice).toBe(100_000);
    expect(
      effectiveUnitPrice(input, [rule({ salePricePaisa: 90_000 }), rule({ discountPercent: 20, campaignId: "c3" })], at).campaignId,
    ).toBe("c3");
  });

  it("rulePrice clamps percent and handles empty rules", () => {
    expect(rulePrice({ salePricePaisa: null, discountPercent: 150 }, 1000)).toBe(0);
    expect(rulePrice({ salePricePaisa: null, discountPercent: null }, 1000)).toBeNull();
    expect(rulePrice({ salePricePaisa: -5, discountPercent: null }, 1000)).toBe(0);
  });
});
