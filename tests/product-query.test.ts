import { describe, expect, it } from "vitest";
import { applyProductQuery, buildFacets, paginate, parseProductQuery, PAGE_SIZE, queryToSearchParams } from "@/lib/product-query";
import { PRODUCTS } from "@/data/products";

describe("parseProductQuery", () => {
  it("falls back to safe defaults for bad input", () => {
    const query = parseProductQuery({ sort: "drop-table", page: "-4", minPrice: "abc" });
    expect(query.sort).toBe("relevance");
    expect(query.page).toBe(1);
    expect(query.minPrice).toBeUndefined();
  });

  it("collects repeated brand and attribute params", () => {
    const query = parseProductQuery({ brand: ["bazarplus", "techwave"], attr_color: ["কালো", "নীল"] });
    expect(query.brands).toEqual(["bazarplus", "techwave"]);
    expect(query.attrs).toEqual({ color: ["কালো", "নীল"] });
  });

  it("round-trips through queryToSearchParams", () => {
    const query = parseProductQuery({ q: "পাঞ্জাবি", minPrice: "500", sort: "rating", page: "3" });
    const again = parseProductQuery(Object.fromEntries(queryToSearchParams(query)));
    expect(again).toEqual(query);
  });
});

describe("applyProductQuery", () => {
  it("filters by price range", () => {
    const query = parseProductQuery({ minPrice: "1000", maxPrice: "2000" });
    const results = applyProductQuery(PRODUCTS, query);
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((p) => p.price >= 1000 && p.price <= 2000)).toBe(true);
  });

  it("filters by minimum rating", () => {
    const results = applyProductQuery(PRODUCTS, parseProductQuery({ minRating: "4.5" }));
    expect(results.every((p) => p.rating >= 4.5)).toBe(true);
  });

  it("sorts by price ascending and descending", () => {
    const asc = applyProductQuery(PRODUCTS, parseProductQuery({ sort: "price-asc" }));
    const desc = applyProductQuery(PRODUCTS, parseProductQuery({ sort: "price-desc" }));
    expect(asc[0].price).toBeLessThanOrEqual(asc[asc.length - 1].price);
    expect(desc[0].price).toBeGreaterThanOrEqual(desc[desc.length - 1].price);
  });

  it("matches text in name, brand and tags", () => {
    const results = applyProductQuery(PRODUCTS, parseProductQuery({ q: "মধু" }));
    expect(results.map((p) => p.id)).toContain("gr-honey");
  });

  it("combines attribute values with OR inside a key and AND across keys", () => {
    const results = applyProductQuery(PRODUCTS, parseProductQuery({ attr_size: ["M", "L"], attr_color: ["নীল"] }));
    expect(results.every((p) => p.variants.some((v) => ["M", "L"].includes(v.options.size) && v.options.color === "নীল"))).toBe(true);
  });
});

describe("paginate", () => {
  const items = Array.from({ length: 30 }, (_, i) => i);

  it("returns the requested page", () => {
    const page = paginate(items, 2);
    expect(page.items).toHaveLength(PAGE_SIZE);
    expect(page.items[0]).toBe(PAGE_SIZE);
    expect(page.totalPages).toBe(3);
  });

  it("clamps a page past the end to the last page", () => {
    expect(paginate(items, 99).page).toBe(3);
  });

  it("returns one empty page for an empty list", () => {
    const page = paginate([], 1);
    expect(page.totalPages).toBe(1);
    expect(page.items).toHaveLength(0);
  });
});

describe("buildFacets", () => {
  it("counts brands and prices across the given products", () => {
    const facets = buildFacets(PRODUCTS, []);
    const total = facets.brands.reduce((sum, b) => sum + b.count, 0);
    expect(total).toBe(PRODUCTS.length);
    expect(facets.priceMin).toBeLessThanOrEqual(facets.priceMax);
  });
});
