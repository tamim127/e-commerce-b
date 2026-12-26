"use client";

import { useRouter } from "next/navigation";
import { hrefWith, SORT_OPTIONS, type ProductQuery, type SortKey } from "@/lib/product-query";
import { useLocale } from "@/lib/i18n/use-locale";

/** English names for the sort options in `src/lib/product-query.ts`, which are stored in Bengali. */
const SORT_LABELS_EN: Record<SortKey, string> = {
  relevance: "Relevance",
  popular: "Popular",
  newest: "Newest",
  rating: "Rating",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
};

export function SortSelect({ basePath, query }: { basePath: string; query: ProductQuery }) {
  const router = useRouter();
  const { pick } = useLocale();

  return (
    <label className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
      <span className="whitespace-nowrap">{pick("সাজান:", "Sort by:")}</span>
      <select
        value={query.sort}
        onChange={(event) => router.push(hrefWith(basePath, { ...query, sort: event.target.value as SortKey, page: 1 }))}
        className="h-9 cursor-pointer rounded-lg border border-ink-200 bg-white/70 px-3 text-sm text-ink-800 outline-none focus:border-brand-500"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {pick(option.label, SORT_LABELS_EN[option.value])}
          </option>
        ))}
      </select>
    </label>
  );
}
