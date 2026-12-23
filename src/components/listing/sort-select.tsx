"use client";

import { useRouter } from "next/navigation";
import { hrefWith, SORT_OPTIONS, type ProductQuery, type SortKey } from "@/lib/product-query";

export function SortSelect({ basePath, query }: { basePath: string; query: ProductQuery }) {
  const router = useRouter();

  return (
    <label className="flex flex-wrap items-center gap-2 text-sm text-ink-600">
      <span className="whitespace-nowrap">সাজান:</span>
      <select
        value={query.sort}
        onChange={(event) => router.push(hrefWith(basePath, { ...query, sort: event.target.value as SortKey, page: 1 }))}
        className="h-9 cursor-pointer rounded-lg border border-ink-200 bg-white/70 px-3 text-sm text-ink-800 outline-none focus:border-brand-500"
      >
        {SORT_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}
