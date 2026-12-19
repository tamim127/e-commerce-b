import { describe, expect, it } from "vitest";
import { PRODUCT_NAMES_BN } from "@/data/product-names-bn";
import { CATEGORY_MAP, mapDummyProduct, mapDummyReviews, OTHER_BRAND_ID, slugify, USD_TO_BDT, type DummyProduct } from "@/services/remote/dummyjson";

const raw: DummyProduct = {
  id: 7,
  title: "Essence Mascara Lash Princess",
  description: "A long-lasting mascara.",
  price: 10,
  discountPercentage: 20,
  rating: 4.56,
  stock: 42,
  brand: "Essence",
  category: "beauty",
  thumbnail: "https://cdn.dummyjson.com/thumb.webp",
  images: ["https://cdn.dummyjson.com/1.webp"],
  tags: ["beauty"],
  warrantyInformation: "1 week warranty",
  dimensions: { width: 1, height: 2, depth: 3 },
  reviews: [{ rating: 3.4, comment: "Fine.", date: "2025-04-30T09:41:02.053Z", reviewerName: "Asha" }],
};

describe("slugify", () => {
  it("builds lowercase ascii slugs", () => {
    expect(slugify("Eyeshadow Palette, with Mirror!")).toBe("eyeshadow-palette-with-mirror");
  });

  it("falls back for text with no usable characters", () => {
    expect(slugify("!!!")).toBe("item");
  });
});

describe("mapDummyProduct", () => {
  it("skips categories that have no place in the catalogue", () => {
    expect(mapDummyProduct({ ...raw, category: "vehicle" })).toBeNull();
  });

  it("converts USD to Taka rounded to the nearest 10", () => {
    const product = mapDummyProduct(raw);
    expect(product?.price).toBe(Math.round((10 * USD_TO_BDT) / 10) * 10);
  });

  it("derives the original price from the discount", () => {
    const product = mapDummyProduct(raw);
    // 10 USD after a 20% discount means the original price was 12.5 USD.
    expect(product?.compareAtPrice).toBe(Math.round((12.5 * USD_TO_BDT) / 10) * 10);
  });

  it("omits the original price when there is no discount", () => {
    const product = mapDummyProduct({ ...raw, discountPercentage: 0 });
    expect(product?.compareAtPrice).toBeUndefined();
  });

  it("maps the category through the category map", () => {
    expect(mapDummyProduct(raw)?.categoryId).toBe(CATEGORY_MAP.beauty);
  });

  it("uses a fallback brand name when the vendor gives none", () => {
    const product = mapDummyProduct({ ...raw, brand: undefined });
    expect(product?.brandName).toBe("অন্যান্য");
  });

  it("keeps the brand name and id consistent across products of the same brand", () => {
    const a = mapDummyProduct(raw);
    const b = mapDummyProduct({ ...raw, id: 8, title: "Other item" });
    expect(a?.brandId).toBe(b?.brandId);
    expect(a?.brandName).toBe("Essence");
  });

  it("builds a unique slug that includes the vendor id", () => {
    expect(mapDummyProduct(raw)?.slug).toBe("essence-mascara-lash-princess-7");
  });

  it("turns dimensions and warranty into attributes", () => {
    const keys = mapDummyProduct(raw)?.attributes.map((a) => a.key);
    expect(keys).toEqual(["dimensions", "warranty"]);
  });

  it("rounds the rating to one decimal place", () => {
    expect(mapDummyProduct(raw)?.rating).toBe(4.6);
  });
});

describe("mapDummyReviews", () => {
  it("maps reviews onto the product and rounds ratings", () => {
    const [review] = mapDummyReviews(raw, "essence-mascara-lash-princess-7");
    expect(review.productId).toBe("essence-mascara-lash-princess-7");
    expect(review.rating).toBe(3);
    expect(review.createdAt).toBe("2025-04-30");
    expect(review.authorName).toBe("Asha");
  });
});

describe("product names", () => {
  it("uses the Bengali name for a known product id and keeps the English slug", () => {
    const product = mapDummyProduct(raw);
    expect(product?.name).toBe(PRODUCT_NAMES_BN[7]);
    expect(product?.slug).toBe("essence-mascara-lash-princess-7");
  });

  it("falls back to the English title for an unknown product id", () => {
    const product = mapDummyProduct({ ...raw, id: 99999, title: "Unknown Item" });
    expect(product?.name).toBe("Unknown Item");
  });

  it("has a non-empty name for every product id in the lookup", () => {
    const names = Object.values(PRODUCT_NAMES_BN);
    expect(names.every((name) => name.trim().length > 0)).toBe(true);
  });
});

describe("unbranded products", () => {
  it("share the other brand id instead of a slug of the fallback label", () => {
    const product = mapDummyProduct({ ...raw, brand: undefined });
    expect(product?.brandId).toBe(OTHER_BRAND_ID);
  });
});
