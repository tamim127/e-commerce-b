import { describe, expect, it } from "vitest";
import { defaultSelection, isValueAvailable, resolveVariant } from "@/lib/variants";
import { PRODUCTS } from "@/data/products";

const panjabi = PRODUCTS.find((p) => p.id === "ban-cotton-panjabi")!;

describe("variant resolution", () => {
  it("resolves a complete selection to exactly one variant", () => {
    const variant = resolveVariant(panjabi, { color: "নীল", size: "M" });
    expect(variant?.options).toEqual({ color: "নীল", size: "M" });
  });

  it("returns undefined while the selection is incomplete", () => {
    expect(resolveVariant(panjabi, { color: "নীল" })).toBeUndefined();
  });

  it("marks a value unavailable when no in-stock variant matches the other choices", () => {
    const product = {
      ...panjabi,
      variants: panjabi.variants.map((v) => (v.options.color === "নীল" && v.options.size === "XL" ? { ...v, stock: 0 } : v)),
    };
    expect(isValueAvailable(product, { color: "নীল" }, "size", "XL")).toBe(false);
    expect(isValueAvailable(product, { color: "নীল" }, "size", "M")).toBe(true);
  });

  it("starts on an in-stock combination", () => {
    const selection = defaultSelection(panjabi);
    expect(resolveVariant(panjabi, selection)?.stock ?? 0).toBeGreaterThan(0);
  });
});
