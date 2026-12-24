import { alertMatchesRestock, checkAlertTarget, isRestock, normalizeAlertEmail } from "./stock-alerts";

describe("back-in-stock rules (Features v2 #16)", () => {
  it("only a move from empty to available is a restock", () => {
    expect(isRestock(0, 3)).toBe(true);
    expect(isRestock(-1, 1)).toBe(true);
    expect(isRestock(2, 5)).toBe(false);
    expect(isRestock(3, 0)).toBe(false);
    expect(isRestock(0, 0)).toBe(false);
  });

  it("normalises the alert email", () => {
    expect(normalizeAlertEmail("  Buyer@Example.TEST ")).toBe("buyer@example.test");
  });

  it("alerts for a product without variants need zero stock", () => {
    expect(checkAlertTarget({ stock: 0, variants: [] }, null)).toEqual({ ok: true });
    expect(checkAlertTarget({ stock: 4, variants: [] }, null)).toMatchObject({ ok: false, code: "IN_STOCK" });
  });

  it("'any variant' alerts need every active variant out of stock", () => {
    const variants = [
      { id: "a", isActive: true, stock: 0 },
      { id: "b", isActive: true, stock: 2 },
      { id: "c", isActive: false, stock: 0 },
    ];
    expect(checkAlertTarget({ stock: 0, variants }, null)).toMatchObject({ ok: false, code: "IN_STOCK" });
    expect(checkAlertTarget({ stock: 0, variants: [variants[0], variants[2]] }, null)).toEqual({ ok: true });
  });

  it("a variant alert needs that active variant to be out of stock", () => {
    const variants = [
      { id: "a", isActive: true, stock: 0 },
      { id: "b", isActive: true, stock: 2 },
      { id: "c", isActive: false, stock: 0 },
    ];
    expect(checkAlertTarget({ stock: 0, variants }, "a")).toEqual({ ok: true });
    expect(checkAlertTarget({ stock: 0, variants }, "b")).toMatchObject({ ok: false, code: "IN_STOCK" });
    expect(checkAlertTarget({ stock: 0, variants }, "c")).toMatchObject({ ok: false, code: "VARIANT_NOT_FOUND", field: "variantId" });
    expect(checkAlertTarget({ stock: 0, variants }, "zz")).toMatchObject({ ok: false, code: "VARIANT_NOT_FOUND" });
  });

  it("a restock answers exact-variant alerts and product-level alerts only", () => {
    expect(alertMatchesRestock({ variantId: null }, "v1")).toBe(true);
    expect(alertMatchesRestock({ variantId: "v1" }, "v1")).toBe(true);
    expect(alertMatchesRestock({ variantId: "v2" }, "v1")).toBe(false);
  });
});
