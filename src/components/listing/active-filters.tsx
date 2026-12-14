import Link from "next/link";
import { X } from "lucide-react";
import { formatPrice, toBengaliDigits } from "@/lib/format";
import { hrefWith, type ProductFacets, type ProductQuery } from "@/lib/product-query";

interface Chip {
  label: string;
  href: string;
}

/** Removable chips for every active filter. Each chip is a plain link, so it works without JavaScript. */
export function ActiveFilters({ basePath, query, facets }: { basePath: string; query: ProductQuery; facets: ProductFacets }) {
  const chips: Chip[] = [];

  for (const brand of query.brands) {
    chips.push({
      label: facets.brands.find((b) => b.value === brand)?.label ?? brand,
      href: hrefWith(basePath, { ...query, brands: query.brands.filter((b) => b !== brand), page: 1 }),
    });
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const from = query.minPrice !== undefined ? formatPrice(query.minPrice) : formatPrice(0);
    const to = query.maxPrice !== undefined ? formatPrice(query.maxPrice) : "এর উপরে";
    chips.push({
      label: query.maxPrice !== undefined ? `${from} – ${to}` : `${from} ${to}`,
      href: hrefWith(basePath, { ...query, minPrice: undefined, maxPrice: undefined, page: 1 }),
    });
  }

  if (query.minRating !== undefined) {
    chips.push({
      label: `${toBengaliDigits(query.minRating)} ★ এবং তার বেশি`,
      href: hrefWith(basePath, { ...query, minRating: undefined, page: 1 }),
    });
  }

  for (const [key, values] of Object.entries(query.attrs)) {
    const attribute = facets.attributes.find((a) => a.key === key);
    for (const value of values) {
      chips.push({
        label: attribute?.options.find((o) => o.value === value)?.label ?? value,
        href: hrefWith(basePath, { ...query, attrs: { ...query.attrs, [key]: values.filter((v) => v !== value) }, page: 1 }),
      });
    }
  }

  if (chips.length === 0) return null;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <Link
          key={`${chip.label}-${chip.href}`}
          href={chip.href}
          aria-label={`${chip.label} ফিল্টার সরান`}
          className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-medium text-brand-800 transition hover:bg-brand-100"
        >
          {chip.label}
          <X className="size-3" aria-hidden />
        </Link>
      ))}
      <Link href={hrefWith(basePath, { q: query.q, sort: query.sort })} className="text-xs font-semibold text-ink-600 underline-offset-4 hover:text-brand-700 hover:underline">
        সব মুছুন
      </Link>
    </div>
  );
}
