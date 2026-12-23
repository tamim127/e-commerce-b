"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatPrice, toBengaliDigits } from "@/lib/format";
import { hrefWith, type ProductFacets, type ProductQuery } from "@/lib/product-query";

interface FilterPanelProps {
  basePath: string;
  query: ProductQuery;
  facets: ProductFacets;
  /** Called after navigation, e.g. to close the mobile drawer. */
  onApply?: () => void;
}

interface Selection {
  brands: string[];
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  attrs: Record<string, string[]>;
}

const RATING_OPTIONS = [4, 3, 2, 1];

const PRICE_PRESETS: Array<{ label: string; min?: number; max?: number }> = [
  { label: "১০০০ টাকার নিচে", max: 1000 },
  { label: "১০০০ – ৩০০০", min: 1000, max: 3000 },
  { label: "৩০০০ টাকার উপরে", min: 3000 },
];

function parsePrice(input: string): number | undefined {
  if (input.trim() === "") return undefined;
  const value = Number(input);
  return Number.isFinite(value) && value >= 0 ? Math.round(value) : undefined;
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

/**
 * Sidebar / drawer filter form. Local draft state is applied to the URL on submit.
 * The parent keys this component by the query, so it resets when the URL changes.
 */
export function FilterPanel({ basePath, query, facets, onApply }: FilterPanelProps) {
  const router = useRouter();
  const [minPrice, setMinPrice] = useState(query.minPrice?.toString() ?? "");
  const [maxPrice, setMaxPrice] = useState(query.maxPrice?.toString() ?? "");
  const [brands, setBrands] = useState<string[]>(query.brands);
  const [minRating, setMinRating] = useState<number | undefined>(query.minRating);
  const [attrs, setAttrs] = useState<Record<string, string[]>>(query.attrs);

  function navigate(selection: Selection) {
    router.push(hrefWith(basePath, { q: query.q, sort: query.sort, page: 1, ...selection }));
    onApply?.();
  }

  function apply() {
    const lo = parsePrice(minPrice);
    const hi = parsePrice(maxPrice);
    const [min, max] = lo !== undefined && hi !== undefined && lo > hi ? [hi, lo] : [lo, hi];
    navigate({ brands, minPrice: min, maxPrice: max, minRating, attrs });
  }

  function clear() {
    setMinPrice("");
    setMaxPrice("");
    setBrands([]);
    setMinRating(undefined);
    setAttrs({});
    navigate({ brands: [], attrs: {}, minPrice: undefined, maxPrice: undefined, minRating: undefined });
  }

  function toggleAttr(key: string, value: string) {
    setAttrs((current) => {
      const next = toggle(current[key] ?? [], value);
      const updated = { ...current, [key]: next };
      if (next.length === 0) delete updated[key];
      return updated;
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        apply();
      }}
      className="space-y-6"
      aria-label="পণ্য ফিল্টার"
    >
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-semibold text-ink-900">দাম</legend>
        <div className="flex items-center gap-2">
          <label className="flex-1">
            <span className="sr-only">সর্বনিম্ন দাম</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="সর্বনিম্ন"
              value={minPrice}
              onChange={(e) => setMinPrice(e.target.value)}
              className="h-10 w-full rounded-lg border border-input bg-white/70 px-2 text-xs outline-none placeholder:text-ink-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </label>
          <span className="text-ink-400" aria-hidden>–</span>
          <label className="flex-1">
            <span className="sr-only">সর্বোচ্চ দাম</span>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              placeholder="সর্বোচ্চ"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              className="h-10 w-full rounded-lg border border-input bg-white/70 px-2 text-xs outline-none placeholder:text-ink-500 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
          </label>
        </div>
        {facets.priceMin || facets.priceMax ? (
          <p className="text-xs text-ink-500">এই তালিকায় দাম {formatPrice(facets.priceMin ?? 0)} – {formatPrice(facets.priceMax ?? 0)}</p>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => navigate({ brands, attrs, minRating, minPrice: preset.min, maxPrice: preset.max })}
              className="rounded-full border border-ink-200 px-2.5 py-1 text-xs text-ink-700 transition hover:border-brand-400 hover:text-brand-700"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold text-ink-900">রেটিং</legend>
        {RATING_OPTIONS.map((rating) => (
          <label key={rating} className="flex cursor-pointer items-center gap-2 text-sm text-ink-700">
            <input
              type="radio"
              name="minRating"
              checked={minRating === rating}
              onChange={() => setMinRating(rating)}
              className="size-4 accent-brand-600"
            />
            <span>{toBengaliDigits(rating)} ★ এবং তার বেশি</span>
          </label>
        ))}
      </fieldset>

      {facets.brands.length > 0 ? (
        <fieldset className="space-y-2">
          <legend className="mb-2 text-sm font-semibold text-ink-900">ব্র্যান্ড</legend>
          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {facets.brands.map((brand) => (
              <CheckboxRow
                key={brand.value}
                label={brand.label}
                count={brand.count}
                checked={brands.includes(brand.value)}
                onChange={() => setBrands((current) => toggle(current, brand.value))}
              />
            ))}
          </div>
        </fieldset>
      ) : null}

      {facets.attributes.map((attribute) => (
        <fieldset key={attribute.key} className="space-y-2">
          <legend className="mb-2 text-sm font-semibold text-ink-900">{attribute.label}</legend>
          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {attribute.options.map((option) => (
              <CheckboxRow
                key={option.value}
                label={option.label}
                count={option.count}
                checked={(attrs[attribute.key] ?? []).includes(option.value)}
                onChange={() => toggleAttr(attribute.key, option.value)}
              />
            ))}
          </div>
        </fieldset>
      ))}

      <div className="sticky bottom-0 -mx-1 flex gap-2 bg-white/80 pt-2 backdrop-blur-md">
        <Button type="submit" className="h-10 flex-1 bg-brand-600 text-white hover:bg-brand-700">
          ফিল্টার প্রয়োগ
        </Button>
        <Button type="button" variant="outline" onClick={clear} className="h-10">
          মুছুন
        </Button>
      </div>
    </form>
  );
}

function CheckboxRow({ label, count, checked, onChange }: { label: string; count: number; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-ink-700">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 rounded accent-brand-600" />
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-xs text-ink-500">{toBengaliDigits(count)}</span>
    </label>
  );
}
