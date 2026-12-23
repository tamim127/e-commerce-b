import {
  buildAttributeFacets,
  buildSearchText,
  buildTree,
  descendantIds,
  escapeLike,
  parseAttrFilters,
  parseSort,
  priceRange,
  relevanceWindows,
  slugify,
  wouldCreateCycle,
} from "./catalog-query";

describe("catalog query helpers", () => {
  it("parses sort with a safe default", () => {
    expect(parseSort("price-asc")).toBe("price-asc");
    expect(parseSort("drop table")).toBe("relevance");
    expect(parseSort(undefined)).toBe("relevance");
  });

  it("parses attr_ filters, dedupes and bounds them", () => {
    expect(parseAttrFilters({ attr_color: ["কালো", "Red", "কালো", ""], attr_size: "M", q: "x", "attr_bad key": "1" })).toEqual({
      color: ["কালো", "Red"],
      size: ["M"],
    });
  });

  it.each([
    [1, 12, 30, { first: { skip: 0, take: 12 }, second: { skip: 0, take: 0 } }],
    [3, 12, 30, { first: { skip: 24, take: 6 }, second: { skip: 0, take: 6 } }],
    [4, 12, 30, { first: { skip: 30, take: 0 }, second: { skip: 6, take: 12 } }],
    [1, 12, 0, { first: { skip: 0, take: 0 }, second: { skip: 0, take: 12 } }],
  ])("relevance windows page %i size %i first=%i", (page, size, n, expected) => {
    expect(relevanceWindows(page, size, n)).toEqual(expected);
  });

  const cats = [
    { id: "a", parentId: null, position: 1 },
    { id: "b", parentId: "a", position: 2 },
    { id: "c", parentId: "b", position: 1 },
    { id: "d", parentId: null, position: 0 },
  ];

  it("collects descendants", () => {
    expect(descendantIds(cats, "a").sort()).toEqual(["a", "b", "c"]);
    expect(descendantIds(cats, "d")).toEqual(["d"]);
  });

  it("detects cycles", () => {
    expect(wouldCreateCycle(cats, "a", "c")).toBe(true);
    expect(wouldCreateCycle(cats, "a", "a")).toBe(true);
    expect(wouldCreateCycle(cats, "c", "d")).toBe(false);
    expect(wouldCreateCycle(cats, "c", null)).toBe(false);
  });

  it("builds a sorted tree", () => {
    const tree = buildTree(cats);
    expect(tree.map((n) => n.id)).toEqual(["d", "a"]);
    expect(tree[1].children[0].children[0].id).toBe("c");
  });

  it("builds search text and escapes LIKE input", () => {
    expect(buildSearchText({ name: "সুতি শাড়ি", nameEn: "Cotton Saree", brandName: "Aarong", tags: ["Eid"], skus: ["SKU-1", null] })).toBe(
      "সুতি শাড়ি cotton saree aarong eid sku-1",
    );
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });

  it("slugifies latin text and drops other scripts", () => {
    expect(slugify("  Men's T-Shirt  2026 ")).toBe("mens-t-shirt-2026");
    expect(slugify("শাড়ি")).toBe("");
  });

  it("builds attribute facets from attributes and variants", () => {
    const facets = buildAttributeFacets(
      [
        {
          attributes: [{ key: "fabric", label: "কাপড়", value: "সুতি", unit: null }],
          variantOptions: [{ key: "size", label: "সাইজ" }],
          variants: [{ options: { size: "M" } }, { options: { size: "L" } }],
        },
        { attributes: [{ key: "fabric", label: "কাপড়", value: "সুতি", unit: null }], variantOptions: [], variants: [] },
      ],
      null,
    );
    expect(facets).toEqual([
      { key: "fabric", label: "কাপড়", options: [{ value: "সুতি", label: "সুতি", count: 2 }] },
      {
        key: "size",
        label: "সাইজ",
        options: [
          { value: "L", label: "L", count: 1 },
          { value: "M", label: "M", count: 1 },
        ],
      },
    ]);
  });

  it("rounds price range to hundreds", () => {
    expect(priceRange(250, 1820)).toEqual({ priceMin: 200, priceMax: 1900 });
    expect(priceRange(null, null)).toEqual({ priceMin: 0, priceMax: 0 });
  });
});
