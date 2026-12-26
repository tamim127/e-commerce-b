/*
 * Pure catalogue query helpers: sort keys, relevance pagination, category tree walks, attribute filters,
 * facets and the denormalised search text. Mirrors src/lib/product-query.ts semantics on the storefront.
 */

export const SORT_KEYS = ["relevance", "popular", "newest", "rating", "price-asc", "price-desc"] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export const ATTR_PREFIX = "attr_";
export const MAX_ATTR_FILTER_KEYS = 10;
export const MAX_ATTR_VALUES = 20;

export function parseSort(raw: unknown): SortKey {
  return typeof raw === "string" && (SORT_KEYS as readonly string[]).includes(raw) ? (raw as SortKey) : "relevance";
}

/** `attr_color=Black&attr_color=Red&attr_size=M` -> { color: ["Black","Red"], size: ["M"] }. Keys/values are bounded. */
export function parseAttrFilters(query: Record<string, unknown>): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const [rawKey, rawValue] of Object.entries(query)) {
    if (!rawKey.startsWith(ATTR_PREFIX)) continue;
    const key = rawKey.slice(ATTR_PREFIX.length).trim();
    if (!/^[\p{L}\p{N}_-]{1,50}$/u.test(key)) continue;
    const values = (Array.isArray(rawValue) ? rawValue : [rawValue])
      .filter((v): v is string => typeof v === "string")
      .map((v) => v.trim())
      .filter((v) => v.length > 0 && v.length <= 100)
      .slice(0, MAX_ATTR_VALUES);
    if (values.length > 0) result[key] = [...new Set(values)];
    if (Object.keys(result).length >= MAX_ATTR_FILTER_KEYS) break;
  }
  return result;
}

export interface Window {
  skip: number;
  take: number;
}

/**
 * Relevance ordering = products whose name matches first, then the rest, each group in a stable order.
 * Given how many products are in the first group, return which slice of each group a page needs.
 */
export function relevanceWindows(page: number, pageSize: number, firstGroupCount: number): { first: Window; second: Window } {
  const start = (page - 1) * pageSize;
  const end = start + pageSize;
  const firstTake = Math.max(0, Math.min(end, firstGroupCount) - start);
  const first = { skip: Math.min(start, firstGroupCount), take: firstTake };
  const second = { skip: Math.max(0, start - firstGroupCount), take: pageSize - firstTake };
  return { first, second };
}

export interface CategoryNode {
  id: string;
  parentId: string | null;
}

/** The category and every descendant (cycle-safe). */
export function descendantIds(categories: readonly CategoryNode[], rootId: string): string[] {
  const children = new Map<string, string[]>();
  for (const c of categories) {
    if (!c.parentId) continue;
    children.set(c.parentId, [...(children.get(c.parentId) ?? []), c.id]);
  }
  const seen = new Set<string>();
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(children.get(id) ?? []));
  }
  return [...seen];
}

/** True when giving `id` the parent `newParentId` would make a loop (including self-parenting). */
export function wouldCreateCycle(categories: readonly CategoryNode[], id: string, newParentId: string | null): boolean {
  if (!newParentId) return false;
  if (newParentId === id) return true;
  return descendantIds(categories, id).includes(newParentId);
}

export type TreeNode<T extends CategoryNode> = T & { children: TreeNode<T>[] };

export function buildTree<T extends CategoryNode & { position: number }>(categories: readonly T[]): TreeNode<T>[] {
  const nodes = new Map<string, TreeNode<T>>(categories.map((c) => [c.id, { ...c, children: [] }]));
  const roots: TreeNode<T>[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const sort = (list: TreeNode<T>[]) => {
    list.sort((a, b) => a.position - b.position);
    list.forEach((n) => sort(n.children));
  };
  sort(roots);
  return roots;
}

/** Lower-cased haystack for ILIKE search: name (Bengali), English name, brand, tags, SKUs. */
export function buildSearchText(parts: {
  name: string;
  nameEn?: string | null;
  brandName?: string | null;
  tags?: readonly string[];
  skus?: readonly (string | null | undefined)[];
}): string {
  return [parts.name, parts.nameEn, parts.brandName, ...(parts.tags ?? []), ...(parts.skus ?? [])]
    .filter((v): v is string => typeof v === "string" && v.trim() !== "")
    .map((v) => v.trim().toLowerCase())
    .join(" ")
    .slice(0, 4000);
}

/** Escape LIKE wildcards so user input is matched literally. */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{Script=Latin}\p{N}\s-]/gu, "")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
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

export interface FacetProductRow {
  attributes: { key: string; label: string; value: string; unit: string | null }[];
  variantOptions: { key: string; label: string }[];
  variants: { options: Record<string, string> }[];
}

/** Attribute facets for the most common keys (or the category's filterable keys), counts per product. */
export function buildAttributeFacets(products: readonly FacetProductRow[], keys: readonly string[] | null, limit = 6): AttributeFacet[] {
  let wanted = keys ? [...keys] : null;
  if (!wanted) {
    const counts = new Map<string, number>();
    for (const p of products) {
      for (const key of new Set([...p.attributes.map((a) => a.key), ...p.variantOptions.map((o) => o.key)]))
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    wanted = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([k]) => k);
  }
  const facets: AttributeFacet[] = [];
  for (const key of wanted) {
    let label = key;
    const counts = new Map<string, { count: number; unit: string | null }>();
    for (const p of products) {
      const values = new Map<string, string | null>();
      for (const a of p.attributes) {
        if (a.key !== key) continue;
        label = a.label || label;
        values.set(a.value, a.unit);
      }
      const option = p.variantOptions.find((o) => o.key === key);
      if (option && label === key) label = option.label || key;
      for (const v of p.variants) {
        const value = v.options?.[key];
        if (typeof value === "string" && value && !values.has(value)) values.set(value, null);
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
    if (options.length > 0) facets.push({ key, label, options });
  }
  return facets;
}

/** Storefront rounds the price slider to whole hundreds (src/lib/product-query.ts buildFacets). */
export function priceRange(minTaka: number | null, maxTaka: number | null): { priceMin: number; priceMax: number } {
  return {
    priceMin: minTaka === null ? 0 : Math.floor(minTaka / 100) * 100,
    priceMax: maxTaka === null ? 0 : Math.ceil(maxTaka / 100) * 100,
  };
}
