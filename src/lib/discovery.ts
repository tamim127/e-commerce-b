/**
 * Pure helpers for Agent 13's discovery features (recently viewed, bought together, quick view, gallery).
 * No React, no I/O: unit tested in src/lib/discovery.test.ts.
 */
import { defaultSelection, resolveVariant } from "@/lib/variants";
import type { Product, ProductVariant } from "@/types";

/** Recently viewed list length (#9). */
export const RECENTLY_VIEWED_MAX = 12;

const SLUG_RE = /^[\p{L}\p{N}][\p{L}\p{N}._~-]{0,199}$/u;

export function isSafeSlug(value: unknown): value is string {
  return typeof value === "string" && SLUG_RE.test(value);
}

/** Untrusted slug list -> unique, valid slugs in order, at most `max`. */
export function cleanSlugList(value: unknown, max = RECENTLY_VIEWED_MAX): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const item of value) {
    if (!isSafeSlug(item) || out.includes(item)) continue;
    out.push(item);
    if (out.length === max) break;
  }
  return out;
}

/** Newest first, no duplicates, capped. */
export function pushRecent(list: readonly string[], slug: string, max = RECENTLY_VIEWED_MAX): string[] {
  if (!isSafeSlug(slug)) return [...list];
  return [slug, ...list.filter((s) => s !== slug)].slice(0, max);
}

/** What a product card needs; drops the long description and attributes to keep the payload small. */
export function toCardProduct(product: Product): Product {
  return { ...product, description: "", attributes: [] };
}

/** The variant a one-click add uses: the first in-stock combination (same rule as the product page default). */
export function defaultVariant(product: Product): ProductVariant | undefined {
  if (product.variantOptions.length === 0) return undefined;
  return resolveVariant(product, defaultSelection(product));
}

export interface BundleLine {
  product: Product;
  variant?: ProductVariant;
  price: number;
  compareAtPrice?: number;
  /** Short option text, e.g. "লাল / M". */
  optionLabel?: string;
  purchasable: boolean;
}

export function bundleLine(product: Product): BundleLine {
  const variant = defaultVariant(product);
  const hasVariants = product.variantOptions.length > 0;
  const stock = variant ? variant.stock : product.stock;
  const price = variant?.price ?? product.price;
  // During a sale campaign the struck price is the price before the sale (list price), as on the product page and in the
  // cart, never the compare-at price (that would show a bigger, misleading discount).
  const compareAtPrice = product.sale
    ? variant
      ? variant.listPrice
      : product.sale.listPrice
    : (variant?.compareAtPrice ?? product.compareAtPrice);
  return {
    product,
    ...(variant ? { variant } : {}),
    price,
    ...(compareAtPrice && compareAtPrice > price ? { compareAtPrice } : {}),
    ...(variant ? { optionLabel: Object.values(variant.options).join(" / ") } : {}),
    purchasable: stock > 0 && (!hasVariants || Boolean(variant)),
  };
}

/** Sum of the selected purchasable lines (display only; the cart and checkout compute the real total). */
export function bundleTotals(lines: readonly BundleLine[], selected: ReadonlySet<string>): { total: number; compareTotal: number; count: number } {
  let total = 0;
  let compareTotal = 0;
  let count = 0;
  for (const line of lines) {
    if (!line.purchasable || !selected.has(line.product.id)) continue;
    total += line.price;
    compareTotal += line.compareAtPrice ?? line.price;
    count += 1;
  }
  return { total, compareTotal, count };
}

/** Index after a swipe/arrow step, wrapping around. */
export function stepIndex(index: number, delta: number, length: number): number {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}

/** Horizontal swipe decision: -1 (next), 1 (previous) or 0, ignoring short or mostly vertical moves. */
export function swipeDirection(dx: number, dy: number, threshold = 40): -1 | 0 | 1 {
  if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.2) return 0;
  return dx < 0 ? -1 : 1;
}

/** Keep a zoomed image's pan offset inside the visible frame (scale >= 1, offsets in px from centre). */
export function clampPan(x: number, y: number, scale: number, width: number, height: number): { x: number; y: number } {
  const maxX = Math.max(0, ((scale - 1) * width) / 2);
  const maxY = Math.max(0, ((scale - 1) * height) / 2);
  return { x: Math.min(maxX, Math.max(-maxX, x)), y: Math.min(maxY, Math.max(-maxY, y)) };
}

/** Countdown parts for a deal; all zero once ended. */
export function countdownParts(endsAt: string, now: number): { total: number; days: number; hours: number; minutes: number; seconds: number } {
  const end = new Date(endsAt).getTime();
  const total = Number.isNaN(end) ? 0 : Math.max(0, Math.floor((end - now) / 1000));
  return {
    total,
    days: Math.floor(total / 86400),
    hours: Math.floor((total % 86400) / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}
