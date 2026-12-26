import { describe, expect, it } from "vitest";
import {
  bundleLine,
  bundleTotals,
  clampPan,
  cleanSlugList,
  countdownParts,
  pushRecent,
  stepIndex,
  swipeDirection,
  toCardProduct,
} from "@/lib/discovery";
import type { Product } from "@/types";

function product(overrides: Partial<Product>): Product {
  return {
    id: "p1",
    slug: "p1",
    name: "Product",
    description: "long text",
    categoryId: "c",
    brandId: "b",
    brandName: "Brand",
    images: ["/a.jpg"],
    price: 1000,
    stock: 3,
    rating: 4,
    reviewsCount: 2,
    attributes: [{ key: "k", label: "K", value: "v" }],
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

describe("recently viewed (#9) list helpers", () => {
  it("puts the newest slug first, removes duplicates and caps the list", () => {
    expect(pushRecent(["a", "b", "c"], "b")).toEqual(["b", "a", "c"]);
    expect(pushRecent(["a", "b"], "c", 2)).toEqual(["c", "a"]);
  });

  it("ignores unsafe slugs", () => {
    expect(pushRecent(["a"], "<script>")).toEqual(["a"]);
  });

  it("cleans untrusted stored lists: valid, unique, capped at 12", () => {
    const many = Array.from({ length: 20 }, (_, i) => `item-${i}`);
    expect(cleanSlugList(["ok", "ok", 5, "bad slug!", "fine-1"])).toEqual(["ok", "fine-1"]);
    expect(cleanSlugList(many)).toHaveLength(12);
    expect(cleanSlugList("not-an-array")).toEqual([]);
  });
});

describe("bought together (#10) bundle", () => {
  it("sums only selected purchasable lines and keeps compare totals", () => {
    const a = bundleLine(product({ id: "a", price: 1000, compareAtPrice: 1500 }));
    const b = bundleLine(product({ id: "b", price: 500 }));
    const out = bundleLine(product({ id: "c", price: 700, stock: 0 }));
    const totals = bundleTotals([a, b, out], new Set(["a", "b", "c"]));
    expect(totals).toEqual({ total: 1500, compareTotal: 2000, count: 2 });
    expect(bundleTotals([a, b], new Set(["b"]))).toEqual({ total: 500, compareTotal: 500, count: 1 });
  });

  it("strikes the list price, not the compare-at price, during a sale", () => {
    const sale = { campaignId: "c1", listPrice: 1100, endsAt: "2026-12-31T17:59:00.000Z" };
    const onSale = bundleLine(product({ id: "s", price: 770, compareAtPrice: 1400, sale }));
    expect(onSale.compareAtPrice).toBe(1100);
    expect(bundleTotals([onSale], new Set(["s"]))).toEqual({ total: 770, compareTotal: 1100, count: 1 });
  });

  it("uses the default variant's own list price during a sale", () => {
    const sale = { campaignId: "c1", listPrice: 650, endsAt: "2026-12-31T17:59:00.000Z" };
    const variant = { id: "v1", sku: "W-1", options: { color: "কালো" }, price: 455, listPrice: 650, compareAtPrice: 900, stock: 5 };
    const line = bundleLine(
      product({ id: "w", price: 455, compareAtPrice: 900, sale, variantOptions: [{ key: "color", label: "রং", values: ["কালো"] }], variants: [variant] }),
    );
    expect(line.compareAtPrice).toBe(650);
  });

  it("marks a product with variants but no default variant as not purchasable", () => {
    const line = bundleLine(product({ variantOptions: [{ key: "size", label: "Size", values: ["M"] }], variants: [] }));
    expect(line.purchasable).toBe(false);
  });

  it("drops long text for card payloads", () => {
    const card = toCardProduct(product({}));
    expect(card.description).toBe("");
    expect(card.attributes).toEqual([]);
  });
});

describe("gallery (#12) gestures and zoom", () => {
  it("wraps the image index in both directions", () => {
    expect(stepIndex(0, -1, 3)).toBe(2);
    expect(stepIndex(2, 1, 3)).toBe(0);
    expect(stepIndex(0, 1, 0)).toBe(0);
  });

  it("reads a horizontal swipe only past the threshold", () => {
    expect(swipeDirection(-60, 5)).toBe(-1);
    expect(swipeDirection(60, 5)).toBe(1);
    expect(swipeDirection(20, 0)).toBe(0);
    expect(swipeDirection(60, 80)).toBe(0);
  });

  it("keeps the pan offset inside the zoomed frame", () => {
    expect(clampPan(500, -500, 2, 200, 100)).toEqual({ x: 100, y: -50 });
    expect(clampPan(10, 10, 1, 200, 100)).toEqual({ x: 0, y: 0 });
  });
});

describe("today's deal (#14) countdown", () => {
  it("splits the remaining time and stops at zero", () => {
    const now = Date.parse("2026-12-24T10:00:00Z");
    expect(countdownParts("2026-12-24T12:30:15Z", now)).toEqual({ total: 9015, days: 0, hours: 2, minutes: 30, seconds: 15 });
    expect(countdownParts("2026-12-24T09:00:00Z", now).total).toBe(0);
    expect(countdownParts("not a date", now).total).toBe(0);
  });
});
