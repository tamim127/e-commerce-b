import { publishErrors, validateAttributes, validateCompareAt, validateVariants } from "./product-validation";

const defs = [
  { key: "color", label: "রং", values: ["কালো", "লাল"] },
  { key: "size", label: "সাইজ", values: ["M", "L"] },
];

describe("product validation", () => {
  it("accepts consistent variants", () => {
    expect(validateVariants(defs, [{ sku: "A", options: { color: "কালো", size: "M" }, price: 100, compareAtPrice: 120 }])).toEqual({});
  });

  it("flags missing variants, unknown values, duplicate SKUs/combos and bad compare-at", () => {
    expect(validateVariants(defs, [])).toHaveProperty("variants");
    expect(validateVariants([], [{ sku: "A", options: {}, price: 1 }])).toHaveProperty("variantOptions");
    const e = validateVariants(defs, [
      { sku: "A", options: { color: "নীল", size: "M" }, price: 100 },
      { sku: "a", options: { color: "কালো", size: "M" }, price: 100, compareAtPrice: 100 },
      { sku: "B", options: { color: "কালো", size: "M" }, price: 100 },
      { sku: "C", options: { color: "কালো" }, price: 100 },
    ]);
    expect(Object.keys(e).sort()).toEqual([
      "variants.0.options",
      "variants.1.compareAtPrice",
      "variants.1.sku",
      "variants.2.options",
      "variants.3.options",
    ]);
  });

  it("allows an inactive duplicate combination", () => {
    expect(
      validateVariants(defs, [
        { sku: "A", options: { color: "কালো", size: "M" }, price: 1 },
        { sku: "B", options: { color: "কালো", size: "M" }, price: 1, isActive: false },
      ]),
    ).toEqual({});
  });

  it("validates attributes and compare-at", () => {
    expect(
      validateAttributes([
        { key: "w", value: "x", valueType: "NUMBER" },
        { key: "w", value: "1" },
      ]),
    ).toEqual({ "attributes.0.value": expect.any(String), "attributes.1.key": expect.any(String) });
    expect(validateCompareAt(100, 90)).toHaveProperty("compareAtPrice");
    expect(validateCompareAt(100, null)).toEqual({});
  });

  it("lists what blocks publishing", () => {
    expect(publishErrors({ name: "x", price: 100, imageCount: 1, hasOptions: false, activeVariantCount: 0, categoryActive: true })).toEqual(
      {},
    );
    expect(
      Object.keys(
        publishErrors({ name: " ", price: 0, imageCount: 0, hasOptions: false, activeVariantCount: 0, categoryActive: false }),
      ).sort(),
    ).toEqual(["categoryId", "images", "name", "price"]);
    expect(
      publishErrors({ name: "x", price: 0, imageCount: 1, hasOptions: true, activeVariantCount: 0, categoryActive: true }),
    ).toHaveProperty("variants");
  });
});
