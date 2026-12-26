"use client";

import { useId } from "react";
import { Plus, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminI18n } from "../admin-i18n";

export interface OptionDraft {
  key: string;
  label: string;
  /** Comma-separated values as typed. */
  values: string;
}

export interface VariantDraft {
  /** Existing variant id (update); undefined for new rows. */
  id?: string;
  sku: string;
  options: Record<string, string>;
  price: string;
  compareAtPrice: string;
  /** Initial stock, new variants only (existing stock changes go through Inventory). */
  stock: string;
  currentStock?: number;
  isActive: boolean;
}

export const splitValues = (s: string) =>
  s
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

const inputCls =
  "w-full min-w-0 rounded-md border border-input bg-white px-2 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

function cartesian(defs: { key: string; values: string[] }[]): Record<string, string>[] {
  return defs.reduce<Record<string, string>[]>((acc, d) => acc.flatMap((combo) => d.values.map((v) => ({ ...combo, [d.key]: v }))), [{}]);
}

export function VariantsEditor({
  options,
  variants,
  onOptions,
  onVariants,
  fieldErrors,
  baseSku,
  basePrice,
}: {
  options: OptionDraft[];
  variants: VariantDraft[];
  onOptions: (o: OptionDraft[]) => void;
  onVariants: (v: VariantDraft[]) => void;
  fieldErrors: Record<string, string>;
  baseSku: string;
  basePrice: string;
}) {
  const id = useId();
  const { pick, count } = useAdminI18n();
  const defs = options.filter((o) => o.key.trim()).map((o) => ({ key: o.key.trim(), label: o.label.trim() || o.key.trim(), values: splitValues(o.values) }));

  function generate() {
    const existing = new Map(variants.map((v) => [JSON.stringify(defs.map((d) => v.options[d.key] ?? "")), v]));
    const next = cartesian(defs.filter((d) => d.values.length > 0)).map((combo, i) => {
      const key = JSON.stringify(defs.map((d) => combo[d.key] ?? ""));
      const found = existing.get(key);
      if (found) return found;
      const suffix = defs.map((d) => combo[d.key]).join("-").replace(/\s+/g, "").toUpperCase();
      return { sku: `${baseSku || "SKU"}-${suffix || i + 1}`.slice(0, 64), options: combo, price: basePrice, compareAtPrice: "", stock: "0", isActive: true } satisfies VariantDraft;
    });
    // Existing variants that no longer match a combination are kept but deactivated (the API deactivates omitted ones too).
    const kept = variants.filter((v) => v.id && !next.includes(v)).map((v) => ({ ...v, isActive: false }));
    onVariants([...next, ...kept]);
  }

  const setVariant = (i: number, patch: Partial<VariantDraft>) => onVariants(variants.map((v, k) => (k === i ? { ...v, ...patch } : v)));
  const fe = (k: string) => fieldErrors[k];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="text-sm font-semibold text-ink-900">{pick("অপশন", "Options")}</h3>
        <p className="mb-2 text-xs text-ink-500">
          {pick(
            "যেমন: কী = color, নাম = রং, মান = লাল, নীল। অপশন না থাকলে পণ্যটি ভ্যারিয়েন্ট ছাড়াই বিক্রি হবে।",
            "For example: key = color, name = Colour, values = red, blue. Without options, the product is sold without variants.",
          )}
        </p>
        <ul className="flex flex-col gap-2">
          {options.map((o, i) => (
            <li key={i} className="grid grid-cols-1 gap-2 rounded-lg border border-border p-2 sm:grid-cols-[1fr_1fr_2fr_auto] sm:items-end">
              <div>
                <label className="text-xs text-ink-600" htmlFor={`${id}-ok-${i}`}>
                  {pick("কী (ইংরেজি)", "Key (English)")}
                </label>
                <input
                  id={`${id}-ok-${i}`}
                  className={inputCls}
                  value={o.key}
                  maxLength={50}
                  aria-invalid={fe(`variantOptions.${i}.key`) ? true : undefined}
                  onChange={(e) => onOptions(options.map((x, k) => (k === i ? { ...x, key: e.target.value } : x)))}
                />
              </div>
              <div>
                <label className="text-xs text-ink-600" htmlFor={`${id}-ol-${i}`}>
                  {pick("নাম", "Name")}
                </label>
                <input
                  id={`${id}-ol-${i}`}
                  className={inputCls}
                  value={o.label}
                  maxLength={60}
                  onChange={(e) => onOptions(options.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))}
                />
              </div>
              <div>
                <label className="text-xs text-ink-600" htmlFor={`${id}-ov-${i}`}>
                  {pick("মানগুলো (কমা দিয়ে আলাদা)", "Values (separated by commas)")}
                </label>
                <input
                  id={`${id}-ov-${i}`}
                  className={inputCls}
                  value={o.values}
                  aria-invalid={fe(`variantOptions.${i}.values`) ? true : undefined}
                  onChange={(e) => onOptions(options.map((x, k) => (k === i ? { ...x, values: e.target.value } : x)))}
                />
              </div>
              <Button
                type="button"
                variant="destructive"
                size="icon-sm"
                onClick={() => onOptions(options.filter((_, k) => k !== i))}
                aria-label={pick(`অপশন ${i + 1} সরান`, `Remove option ${i + 1}`)}
              >
                <Trash2 aria-hidden />
              </Button>
              {fe(`variantOptions.${i}.key`) || fe(`variantOptions.${i}.values`) ? (
                <p className="text-xs text-rose-700 sm:col-span-4">{fe(`variantOptions.${i}.key`) ?? fe(`variantOptions.${i}.values`)}</p>
              ) : null}
            </li>
          ))}
        </ul>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onOptions([...options, { key: "", label: "", values: "" }])} disabled={options.length >= 10}>
            <Plus aria-hidden /> {pick("অপশন যোগ করুন", "Add option")}
          </Button>
          {defs.length > 0 ? (
            <Button type="button" variant="outline" size="sm" onClick={generate}>
              <Wand2 aria-hidden /> {pick("সব কম্বিনেশন তৈরি করুন", "Generate all combinations")}
            </Button>
          ) : null}
        </div>
      </div>

      {defs.length > 0 ? (
        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {pick(`ভ্যারিয়েন্ট (${count(variants.length)})`, `Variants (${count(variants.length)})`)}
          </h3>
          {fe("variants") ? <p className="text-xs text-rose-700">{fe("variants")}</p> : null}
          {variants.length === 0 ? (
            <p className="mt-1 text-sm text-ink-500">
              {pick("“সব কম্বিনেশন তৈরি করুন” চাপুন বা নিজে যোগ করুন।", "Press “Generate all combinations” or add them yourself.")}
            </p>
          ) : null}
          <div className="-mx-4 mt-2 overflow-x-auto sm:mx-0">
            <table className="w-full min-w-[760px] text-sm" aria-label={pick("ভ্যারিয়েন্ট", "Variants")}>
              <thead>
                <tr className="text-left text-xs text-ink-500">
                  {defs.map((d) => (
                    <th key={d.key} scope="col" className="px-1 py-1 font-semibold">
                      {d.label}
                    </th>
                  ))}
                  <th scope="col" className="px-1 py-1 font-semibold">
                    SKU
                  </th>
                  <th scope="col" className="px-1 py-1 font-semibold">
                    {pick("দাম (৳)", "Price (৳)")}
                  </th>
                  <th scope="col" className="px-1 py-1 font-semibold">
                    {pick("আগের দাম (৳)", "Compare-at price (৳)")}
                  </th>
                  <th scope="col" className="px-1 py-1 font-semibold">
                    {pick("স্টক", "Stock")}
                  </th>
                  <th scope="col" className="px-1 py-1 font-semibold">
                    {pick("সক্রিয়", "Active")}
                  </th>
                  <th scope="col" className="px-1 py-1">
                    <span className="sr-only">{pick("সরান", "Remove")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {variants.map((v, i) => {
                  const rowLabel = pick(`ভ্যারিয়েন্ট ${i + 1}`, `Variant ${i + 1}`);
                  const err =
                    fe(`variants.${i}.sku`) ??
                    fe(`variants.${i}.options`) ??
                    fe(`variants.${i}.price`) ??
                    fe(`variants.${i}.compareAtPrice`) ??
                    fe(`variants.${i}.stock`);
                  return (
                    <tr key={v.id ?? `new-${i}`} className="align-top">
                      {defs.map((d) => (
                        <td key={d.key} className="px-1 py-1">
                          <select
                            aria-label={`${rowLabel}: ${d.label}`}
                            className={inputCls}
                            value={v.options[d.key] ?? ""}
                            onChange={(e) => setVariant(i, { options: { ...v.options, [d.key]: e.target.value } })}
                          >
                            <option value="">—</option>
                            {d.values.map((val) => (
                              <option key={val} value={val}>
                                {val}
                              </option>
                            ))}
                            {v.options[d.key] && !d.values.includes(v.options[d.key]) ? (
                              <option value={v.options[d.key]}>{v.options[d.key]}</option>
                            ) : null}
                          </select>
                        </td>
                      ))}
                      <td className="px-1 py-1">
                        <input
                          aria-label={`${rowLabel}: SKU`}
                          className={inputCls}
                          value={v.sku}
                          maxLength={64}
                          aria-invalid={fe(`variants.${i}.sku`) ? true : undefined}
                          onChange={(e) => setVariant(i, { sku: e.target.value })}
                        />
                        {err ? <p className="mt-0.5 text-xs text-rose-700">{err}</p> : null}
                      </td>
                      <td className="px-1 py-1">
                        <input
                          aria-label={pick(`${rowLabel}: দাম`, `${rowLabel}: price`)}
                          className={inputCls}
                          inputMode="decimal"
                          value={v.price}
                          aria-invalid={fe(`variants.${i}.price`) ? true : undefined}
                          onChange={(e) => setVariant(i, { price: e.target.value })}
                        />
                      </td>
                      <td className="px-1 py-1">
                        <input
                          aria-label={pick(`${rowLabel}: আগের দাম`, `${rowLabel}: compare-at price`)}
                          className={inputCls}
                          inputMode="decimal"
                          value={v.compareAtPrice}
                          onChange={(e) => setVariant(i, { compareAtPrice: e.target.value })}
                        />
                      </td>
                      <td className="px-1 py-1">
                        {v.id ? (
                          <span className="inline-block py-1 tabular-nums" title={pick("স্টক বদলাতে ইনভেন্টরি পাতা ব্যবহার করুন", "To change stock, use the Inventory page")}>
                            {count(v.currentStock ?? 0)}
                          </span>
                        ) : (
                          <input
                            aria-label={pick(`${rowLabel}: প্রারম্ভিক স্টক`, `${rowLabel}: opening stock`)}
                            className={inputCls}
                            inputMode="numeric"
                            value={v.stock}
                            onChange={(e) => setVariant(i, { stock: e.target.value })}
                          />
                        )}
                      </td>
                      <td className="px-1 py-1 text-center">
                        <input
                          type="checkbox"
                          aria-label={pick(`${rowLabel}: সক্রিয়`, `${rowLabel}: active`)}
                          className="mt-1.5 size-4 accent-brand-600"
                          checked={v.isActive}
                          onChange={(e) => setVariant(i, { isActive: e.target.checked })}
                        />
                      </td>
                      <td className="px-1 py-1">
                        {v.id ? null : (
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon-sm"
                            onClick={() => onVariants(variants.filter((_, k) => k !== i))}
                            aria-label={pick(`${rowLabel} সরান`, `Remove ${rowLabel.toLowerCase()}`)}
                          >
                            <Trash2 aria-hidden />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => onVariants([...variants, { sku: "", options: {}, price: basePrice, compareAtPrice: "", stock: "0", isActive: true }])}
          >
            <Plus aria-hidden /> {pick("ভ্যারিয়েন্ট যোগ করুন", "Add variant")}
          </Button>
          <p className="mt-1 text-xs text-ink-500">
            {pick(
              "বিদ্যমান ভ্যারিয়েন্টের স্টক ইনভেন্টরি পাতা থেকে বদলান। বিদ্যমান ভ্যারিয়েন্ট মোছা যায় না, নিষ্ক্রিয় করা যায়।",
              "Change stock for existing variants on the Inventory page. Existing variants cannot be deleted, only deactivated.",
            )}
          </p>
        </div>
      ) : null}
    </div>
  );
}
