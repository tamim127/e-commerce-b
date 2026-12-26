"use client";

import { useLocale } from "@/lib/i18n/use-locale";
import { cn } from "@/lib/utils";
import { isValueAvailable, type VariantSelection } from "@/lib/variants";
import type { Product } from "@/types";

interface VariantPickerProps {
  product: Product;
  selection: VariantSelection;
  onChange: (key: string, value: string) => void;
}

/** One group of chips per option axis (colour, size, …). Values with no stock for the current choice are struck through. */
export function VariantPicker({ product, selection, onChange }: VariantPickerProps) {
  const { pick } = useLocale();
  return (
    <div className="space-y-4">
      {product.variantOptions.map((option) => (
        <fieldset key={option.key} className="space-y-2">
          <legend className="text-sm font-semibold text-ink-900">
            {option.label}: <span className="font-normal text-ink-600">{selection[option.key] ?? pick("বেছে নিন", "Select")}</span>
          </legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={option.label}>
            {option.values.map((value) => {
              const checked = selection[option.key] === value;
              const available = isValueAvailable(product, selection, option.key, value);
              return (
                <label
                  key={value}
                  className={cn(
                    "relative cursor-pointer",
                    !available && "opacity-50",
                  )}
                >
                  <input
                    type="radio"
                    name={`variant-${option.key}`}
                    value={value}
                    checked={checked}
                    onChange={() => onChange(option.key, value)}
                    className="peer sr-only"
                  />
                  <span
                    className={cn(
                      "inline-flex min-w-11 items-center justify-center rounded-xl border px-3.5 py-2 text-sm font-medium transition",
                      "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-500",
                      checked
                        ? "border-brand-600 bg-brand-50 text-brand-800 ring-1 ring-brand-600"
                        : "border-ink-200 bg-white/70 text-ink-700 hover:border-brand-400",
                      !available && "line-through",
                    )}
                  >
                    {value}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
