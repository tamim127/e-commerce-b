import { computeCartTotals, MAX_LINE_QUANTITY, mergeLineQuantities, resolveLine, type LineInput } from "./cart-totals";

const product = { isPublished: true, isVisible: true, deleted: false, hasVariants: false, stock: 5 };
const line = (over: Partial<LineInput> = {}): LineInput => ({
  id: "l1",
  quantity: 2,
  product,
  variant: null,
  variantId: null,
  unitPricePaisa: 10_050,
  ...over,
});

describe("cart line resolution", () => {
  it("prices an available line from the server price", () => {
    expect(resolveLine(line())).toMatchObject({ purchasableQuantity: 2, lineTotalPaisa: 20_100, available: true, issue: null });
  });

  it("caps at stock and flags QUANTITY_REDUCED", () => {
    expect(resolveLine(line({ quantity: 8 }))).toMatchObject({ purchasableQuantity: 5, issue: "QUANTITY_REDUCED", available: true });
  });

  it("caps at the per-line maximum", () => {
    expect(resolveLine(line({ quantity: 50, product: { ...product, stock: 100 } })).purchasableQuantity).toBe(MAX_LINE_QUANTITY);
  });

  it.each([
    ["deleted product", line({ product: null }), "UNAVAILABLE"],
    ["unpublished", line({ product: { ...product, isPublished: false } }), "UNAVAILABLE"],
    ["hidden", line({ product: { ...product, isVisible: false } }), "UNAVAILABLE"],
    ["variant missing", line({ variantId: "v1", variant: null }), "UNAVAILABLE"],
    ["variant inactive", line({ variantId: "v1", variant: { isActive: false, stock: 3 } }), "UNAVAILABLE"],
    ["variant required", line({ product: { ...product, hasVariants: true } }), "VARIANT_REQUIRED"],
    ["out of stock", line({ product: { ...product, stock: 0 } }), "OUT_OF_STOCK"],
  ])("%s", (_name, input, issue) => {
    expect(resolveLine(input)).toMatchObject({ available: false, issue, purchasableQuantity: 0, lineTotalPaisa: 0 });
  });

  it("uses variant stock for variant lines", () => {
    expect(
      resolveLine(line({ variantId: "v1", variant: { isActive: true, stock: 1 }, product: { ...product, hasVariants: true } })),
    ).toMatchObject({
      purchasableQuantity: 1,
      stock: 1,
    });
  });
});

describe("cart totals", () => {
  it("sums only purchasable lines and clamps the discount", () => {
    const lines = [resolveLine(line()), resolveLine(line({ id: "l2", product: { ...product, stock: 0 } }))];
    expect(computeCartTotals(lines, 5_000)).toEqual({ itemCount: 2, subtotalPaisa: 20_100, discountPaisa: 5_000, totalPaisa: 15_100 });
    expect(computeCartTotals(lines, 999_999).totalPaisa).toBe(0);
    expect(computeCartTotals([], 100)).toEqual({ itemCount: 0, subtotalPaisa: 0, discountPaisa: 0, totalPaisa: 0 });
  });
});

describe("merge", () => {
  it("adds matching lines (capped) and appends others", () => {
    const merged = mergeLineQuantities(
      [{ productId: "p1", variantId: null, quantity: 7 }],
      [
        { productId: "p1", variantId: null, quantity: 6 },
        { productId: "p1", variantId: "v1", quantity: 1 },
      ],
    );
    expect(merged).toEqual([
      { productId: "p1", variantId: null, quantity: MAX_LINE_QUANTITY },
      { productId: "p1", variantId: "v1", quantity: 1 },
    ]);
  });
});
