import { describe, expect, it } from "vitest";
import { giftHref, parseGiftParams, recommendGifts, topLevelSlug, type GiftState } from "@/lib/gift-finder";
import type { Product } from "@/types";

const categories = [
  { id: "fashion", slug: "fashion", parentId: null },
  { id: "men-clothing", slug: "men-clothing", parentId: "fashion" },
  { id: "electronics", slug: "electronics", parentId: null },
  { id: "beauty", slug: "beauty", parentId: null },
  { id: "gifts", slug: "gifts", parentId: null },
];

function product(id: string, overrides: Partial<Product>): Product {
  return {
    id,
    slug: id,
    name: id,
    description: "",
    categoryId: "fashion",
    brandId: "b",
    brandName: "Brand",
    images: [],
    price: 1500,
    stock: 5,
    rating: 4,
    reviewsCount: 1,
    attributes: [],
    variantOptions: [],
    variants: [],
    tags: [],
    isFeatured: false,
    isActive: true,
    createdAt: "2026-01-01T00:00:00Z",
    deliveryDays: 2,
    ...overrides,
  } as Product;
}

const catalogue = [
  product("cheap-fashion", { price: 800, categoryId: "men-clothing" }),
  product("mid-fashion", { price: 2000, categoryId: "fashion", rating: 3 }),
  product("mid-beauty", { price: 2500, categoryId: "beauty", rating: 5 }),
  product("mid-gadget", { price: 2900, categoryId: "electronics", rating: 4 }),
  product("out-of-stock", { price: 1200, stock: 0 }),
  product("inactive", { price: 1200, isActive: false }),
  product("expensive", { price: 25000, categoryId: "electronics" }),
  product("zero-price", { price: 0 }),
];

describe("parseGiftParams", () => {
  it("accepts only known values and defaults interest to any", () => {
    expect(parseGiftParams({ who: "partner", budget: "1000-3000", occasion: "eid", interest: "beauty" })).toEqual({
      who: "partner",
      budget: "1000-3000",
      occasion: "eid",
      interest: "beauty",
    });
    expect(parseGiftParams({ who: "boss", budget: "1000-3000", interest: "x" })).toEqual({ who: undefined, budget: "1000-3000", occasion: undefined, interest: "any" });
  });

  it("uses the first value when a parameter is repeated", () => {
    expect(parseGiftParams({ who: ["friend", "parent"] }).who).toBe("friend");
  });
});

describe("giftHref", () => {
  it("keeps the other answers and drops the default interest", () => {
    const state: GiftState = { who: "friend", budget: "under-1000", interest: "any" };
    expect(giftHref(state, { budget: "3000-10000" })).toBe("/gift-finder?who=friend&budget=3000-10000");
    expect(giftHref(state, { interest: "gifts" })).toBe("/gift-finder?who=friend&budget=under-1000&interest=gifts");
    expect(giftHref(state, { budget: undefined })).toBe("/gift-finder?who=friend");
  });

  it("returns the bare page when nothing is chosen", () => {
    expect(giftHref({ interest: "any" }, {})).toBe("/gift-finder");
  });
});

describe("topLevelSlug", () => {
  it("follows parents up to the top-level category", () => {
    expect(topLevelSlug("men-clothing", categories)).toBe("fashion");
    expect(topLevelSlug("beauty", categories)).toBe("beauty");
    expect(topLevelSlug("unknown", categories)).toBeUndefined();
  });
});

describe("recommendGifts", () => {
  it("returns only active, in-stock, priced products inside the budget", () => {
    const result = recommendGifts(catalogue, categories, { who: "friend", budget: "1000-3000", interest: "any" });
    const slugs = result.products.map((p) => p.slug);
    expect(slugs).not.toContain("out-of-stock");
    expect(slugs).not.toContain("inactive");
    expect(slugs).not.toContain("zero-price");
    expect(slugs).not.toContain("expensive");
    expect(slugs).not.toContain("cheap-fashion");
    expect(result.total).toBe(3);
  });

  it("orders by the recipient's preferred groups when no interest is chosen", () => {
    const partner = recommendGifts(catalogue, categories, { who: "partner", budget: "1000-3000", interest: "any" });
    expect(partner.products.map((p) => p.slug)).toEqual(["mid-beauty", "mid-fashion", "mid-gadget"]);
    const friend = recommendGifts(catalogue, categories, { who: "friend", budget: "1000-3000", interest: "any" });
    expect(friend.products[0].slug).toBe("mid-gadget");
  });

  it("filters by the chosen interest group, including its subcategories", () => {
    const result = recommendGifts(catalogue, categories, { who: "self", budget: "under-1000", interest: "fashion" });
    expect(result.products.map((p) => p.slug)).toEqual(["cheap-fashion"]);
  });

  it("uses rating then price within the same rank, and respects the limit", () => {
    const result = recommendGifts(catalogue, categories, { who: "self", budget: "over-10000", interest: "any" }, 1);
    expect(result.products.map((p) => p.slug)).toEqual(["expensive"]);
    expect(result.total).toBe(1);
  });

  it("returns nothing for an empty budget match", () => {
    const result = recommendGifts(catalogue, categories, { who: "child", budget: "under-1000", interest: "gifts" });
    expect(result).toEqual({ products: [], total: 0 });
  });
});
