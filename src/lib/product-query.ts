/*
 * Pure query logic for product listings and search.
 * URL params are the single source of truth; the same functions can run on the
 * server (today, over mock data) or be moved behind an API later.
 */
import type { Product } from "@/types";

export const PAGE_SIZE = 12;

export const SORT_OPTIONS = [
  { value: "relevance", label: "প্রাসঙ্গিকতা" },
  { value: "popular", label: "জনপ্রিয়তা" },
  { value: "newest", label: "নতুন" },
  { value: "rating", label: "রেটিং" },
  { value: "price-asc", label: "দাম: কম থেকে বেশি" },
  { value: "price-desc", label: "দাম: বেশি থেকে কম" },
] as const;

export type SortKey = (typeof SORT_OPTIONS)[number]["value"];

export type RawSearchParams = Record<string, string | string[] | undefined>;

export interface ProductQuery {
  q: string;
  brands: string[];
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  /** Attribute / variant filters keyed by option key, e.g. { color: ["কালো"] }. */
  attrs: Record<string, string[]>;
  sort: SortKey;
  page: number;
}

const ATTR_PREFIX = "attr_";
const SORT_VALUES: ReadonlySet<string> = new Set(SORT_OPTIONS.map((o) => o.value));

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function allValues(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return (Array.isArray(value) ? value : [value]).filter((v) => v.trim() !== "");
}

function numberValue(value: string | string[] | undefined): number | undefined {
  const raw = firstValue(value);
  if (raw === undefined || raw.trim() === "") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

/** Parse Next.js searchParams into a typed, validated query. */
export function parseProductQuery(params: RawSearchParams): ProductQuery {
  const attrs: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(params)) {
    if (!key.startsWith(ATTR_PREFIX)) continue;
    const values = allValues(value);
    if (values.length > 0) attrs[key.slice(ATTR_PREFIX.length)] = values;
  }

  const sortRaw = firstValue(params.sort) ?? "relevance";
  return {
    q: (firstValue(params.q) ?? "").trim(),
    brands: allValues(params.brand),
    minPrice: numberValue(params.minPrice),
    maxPrice: numberValue(params.maxPrice),
    minRating: numberValue(params.minRating),
    attrs,
    sort: (SORT_VALUES.has(sortRaw) ? sortRaw : "relevance") as SortKey,
    page: Math.max(1, Math.floor(numberValue(params.page) ?? 1)),
  };
}

/** Serialise a (partial) query into URL search params. Defaults are omitted to keep URLs short. */
export function queryToSearchParams(query: Partial<ProductQuery>): URLSearchParams {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  for (const brand of query.brands ?? []) params.append("brand", brand);
  if (query.minPrice !== undefined) params.set("minPrice", String(query.minPrice));
  if (query.maxPrice !== undefined) params.set("maxPrice", String(query.maxPrice));
  if (query.minRating !== undefined) params.set("minRating", String(query.minRating));
  for (const [key, values] of Object.entries(query.attrs ?? {})) {
    for (const value of values) params.append(`${ATTR_PREFIX}${key}`, value);
  }
  if (query.sort && query.sort !== "relevance") params.set("sort", query.sort);
  if (query.page && query.page > 1) params.set("page", String(query.page));
  return params;
}

export function hrefWith(basePath: string, query: Partial<ProductQuery>): string {
  const qs = queryToSearchParams(query).toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

/** Case-insensitive text match across name, description, brand and tags. */
export function matchesText(product: Product, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;
  const brandName = product.brandName;
  return [product.name, product.description, brandName, ...product.tags].some((field) =>
    field.toLowerCase().includes(q),
  );
}

/** All values a product offers for an attribute or variant option key. */
export function getFilterValues(product: Product, key: string): string[] {
  const fromAttributes = product.attributes.filter((a) => a.key === key).map((a) => String(a.value));
  const fromVariants = product.variants
    .map((variant) => variant.options[key])
    .filter((value): value is string => Boolean(value));
  return [...new Set([...fromAttributes, ...fromVariants])];
}

function sortProducts(products: Product[], sort: SortKey, q: string): Product[] {
  const list = [...products];
  switch (sort) {
    case "popular":
      return list.sort((a, b) => b.reviewsCount - a.reviewsCount);
    case "newest":
      return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "rating":
      return list.sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
    case "price-asc":
      return list.sort((a, b) => a.price - b.price);
    case "price-desc":
      return list.sort((a, b) => b.price - a.price);
    default:
      return sortByNameMatch(list, q);
  }
}

/** Relevance: products whose name contains the query come first; otherwise keep catalogue order. */
function sortByNameMatch(list: Product[], q: string): Product[] {
  if (!q) return list;
  const needle = q.toLowerCase();
  const rank = (p: Product) => (p.name.toLowerCase().includes(needle) ? 0 : 1);
  return list.sort((a, b) => rank(a) - rank(b));
}

/** Apply every filter in the query, then sort. */
export function applyProductQuery(products: Product[], query: ProductQuery): Product[] {
  const filtered = products.filter((product) => {
    if (!matchesText(product, query.q)) return false;
    if (query.brands.length > 0 && !query.brands.includes(product.brandId)) return false;
    if (query.minPrice !== undefined && product.price < query.minPrice) return false;
    if (query.maxPrice !== undefined && product.price > query.maxPrice) return false;
    if (query.minRating !== undefined && product.rating < query.minRating) return false;
    // Options combine with AND across keys and OR within a key.
    return Object.entries(query.attrs).every(([key, wanted]) => {
      const have = getFilterValues(product, key);
      return wanted.some((value) => have.includes(value));
    });
  });
  return sortProducts(filtered, query.sort, query.q);
}

export function paginate<T>(items: T[], page: number, pageSize = PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(Math.max(1, page), totalPages);
  return {
    items: items.slice((current - 1) * pageSize, current * pageSize),
    page: current,
    totalPages,
    total: items.length,
  };
}

export function countActiveFilters(query: ProductQuery): number {
  const attrCount = Object.values(query.attrs).reduce((sum, values) => sum + values.length, 0);
  const priceCount = query.minPrice !== undefined || query.maxPrice !== undefined ? 1 : 0;
  const ratingCount = query.minRating !== undefined ? 1 : 0;
  return query.brands.length + attrCount + priceCount + ratingCount;
}

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

export interface AttributeFacet {
  key: string;
  label: string;
  options: FacetOption[];
}

export interface ProductFacets {
  brands: FacetOption[];
  attributes: AttributeFacet[];
  priceMin: number;
  priceMax: number;
}

/** Keys that appear most often across the products, used to build filters for search results. */
export function collectAttributeKeys(products: Product[], limit: number): string[] {
  const counts = new Map<string, number>();
  for (const product of products) {
    const keys = new Set([
      ...product.attributes.map((a) => a.key),
      ...product.variantOptions.map((o) => o.key),
    ]);
    for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key]) => key);
}

function findLabel(products: Product[], key: string): string {
  for (const product of products) {
    const attribute = product.attributes.find((a) => a.key === key);
    if (attribute) return attribute.label;
    const option = product.variantOptions.find((o) => o.key === key);
    if (option) return option.label;
  }
  return key;
}

/** Build filter options from a set of products. Counts reflect the base set, not the active filters. */
export function buildFacets(products: Product[], attributeKeys: string[]): ProductFacets {
  const brandCounts = new Map<string, number>();
  const brandNames = new Map<string, string>();
  for (const product of products) {
    brandCounts.set(product.brandId, (brandCounts.get(product.brandId) ?? 0) + 1);
    brandNames.set(product.brandId, product.brandName);
  }
  const brands = [...brandCounts.entries()]
    .map(([id, count]) => ({ value: id, label: brandNames.get(id) || id, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

  const attributes: AttributeFacet[] = [];
  for (const key of attributeKeys) {
    const counts = new Map<string, { count: number; unit?: string }>();
    for (const product of products) {
      const values = new Map<string, string | undefined>();
      for (const attribute of product.attributes) {
        if (attribute.key === key) values.set(String(attribute.value), attribute.unit);
      }
      for (const variant of product.variants) {
        const value = variant.options[key];
        if (value && !values.has(value)) values.set(value, undefined);
      }
      for (const [value, unit] of values) {
        const entry = counts.get(value) ?? { count: 0, unit };
        entry.count += 1;
        counts.set(value, entry);
      }
    }
    const options = [...counts.entries()]
      .map(([value, { count, unit }]) => ({ value, label: unit ? `${value} ${unit}` : value, count }))
      .sort((a, b) => a.label.localeCompare(b.label, "bn"));
    if (options.length > 0) attributes.push({ key, label: findLabel(products, key), options });
  }

  const prices = products.map((p) => p.price);
  return {
    brands,
    attributes,
    priceMin: prices.length > 0 ? Math.floor(Math.min(...prices) / 100) * 100 : 0,
    priceMax: prices.length > 0 ? Math.ceil(Math.max(...prices) / 100) * 100 : 0,
  };
}
