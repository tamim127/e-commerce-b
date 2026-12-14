import type { Product } from "@/types";
import { toBengaliDigits } from "@/lib/format";

/** Specification table built from the product's attributes and variant options. */
export function ProductSpecs({ product, brandName }: { product: Product; brandName?: string }) {
  const rows: Array<[string, string]> = [];
  if (brandName) rows.push(["ব্র্যান্ড", brandName]);
  for (const attribute of product.attributes) {
    const value = String(attribute.value);
    rows.push([attribute.label, attribute.unit ? `${toBengaliDigits(value)} ${attribute.unit}` : value]);
  }
  for (const option of product.variantOptions) {
    rows.push([option.label, option.values.join(", ")]);
  }
  if (rows.length === 0) return null;

  return (
    <dl className="grid overflow-hidden rounded-2xl border border-ink-100 bg-white text-sm sm:grid-cols-2">
      {rows.map(([label, value], index) => (
        <div key={`${label}-${index}`} className="flex flex-col gap-0.5 border-b border-ink-100 px-5 py-3 sm:[&:nth-child(odd)]:border-r">
          <dt className="text-xs font-medium text-ink-500">{label}</dt>
          <dd className="font-medium text-ink-900">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
