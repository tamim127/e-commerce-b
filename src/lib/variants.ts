import type { Product, ProductVariant } from "@/types";

/** Chosen value per option key, e.g. { color: "কালো", size: "M" }. */
export type VariantSelection = Record<string, string>;

/** The variant that matches every option axis, or undefined while the selection is incomplete. */
export function resolveVariant(product: Product, selection: VariantSelection): ProductVariant | undefined {
  if (product.variantOptions.length === 0) return undefined;
  if (!product.variantOptions.every((option) => selection[option.key])) return undefined;
  return product.variants.find((variant) =>
    product.variantOptions.every((option) => variant.options[option.key] === selection[option.key]),
  );
}

/** Whether choosing `value` for `key` leads to at least one in-stock variant, given the other choices. */
export function isValueAvailable(product: Product, selection: VariantSelection, key: string, value: string): boolean {
  const trial: VariantSelection = { ...selection, [key]: value };
  return product.variants.some(
    (variant) =>
      variant.stock > 0 && Object.entries(trial).every(([optionKey, optionValue]) => variant.options[optionKey] === optionValue),
  );
}

/** Start with the first in-stock combination so the page opens on something purchasable. */
export function defaultSelection(product: Product): VariantSelection {
  const first = product.variants.find((variant) => variant.stock > 0) ?? product.variants[0];
  return first ? { ...first.options } : {};
}
