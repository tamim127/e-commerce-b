/* Server-side consistency rules for admin product payloads (pure; returns field errors keyed like the DTO). */

export interface OptionDef {
  key: string;
  label: string;
  values: string[];
}
export interface VariantLike {
  id?: string;
  sku: string;
  options: Record<string, unknown>;
  price: number;
  compareAtPrice?: number | null;
  isActive?: boolean;
}

export function validateVariants(optionDefs: readonly OptionDef[], variants: readonly VariantLike[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const keys = optionDefs.map((o) => o.key);
  if (new Set(keys).size !== keys.length) errors.variantOptions = "অপশনের কী (key) একই হতে পারবে না";
  optionDefs.forEach((o, i) => {
    if (o.values.length === 0) errors[`variantOptions.${i}.values`] = "অন্তত একটি মান দিন";
    if (new Set(o.values).size !== o.values.length) errors[`variantOptions.${i}.values`] = "একই মান দুবার দেওয়া যাবে না";
  });
  if (optionDefs.length > 0 && variants.length === 0) errors.variants = "অপশন থাকলে অন্তত একটি ভ্যারিয়েন্ট দিন";
  if (optionDefs.length === 0 && variants.length > 0) errors.variantOptions = "ভ্যারিয়েন্টের জন্য অপশন (যেমন রং, সাইজ) নির্ধারণ করুন";

  const skus = new Set<string>();
  const combos = new Set<string>();
  variants.forEach((v, i) => {
    const sku = v.sku.trim().toUpperCase();
    if (skus.has(sku)) errors[`variants.${i}.sku`] = "একই SKU দুবার দেওয়া যাবে না";
    skus.add(sku);
    const optionKeys = Object.keys(v.options);
    const wrongKeys = optionKeys.length !== keys.length || optionKeys.some((k) => !keys.includes(k));
    if (wrongKeys) {
      errors[`variants.${i}.options`] = `প্রতিটি অপশন (${keys.join(", ")}) এর একটি মান দিন`;
      return;
    }
    for (const def of optionDefs) {
      const value = v.options[def.key];
      if (typeof value !== "string" || !def.values.includes(value)) {
        errors[`variants.${i}.options`] = `"${def.label}" এর মান তালিকায় নেই`;
        return;
      }
    }
    const combo = keys.map((k) => `${k}=${String(v.options[k])}`).join("|");
    if (combos.has(combo) && v.isActive !== false) errors[`variants.${i}.options`] = "এই অপশন-সমন্বয়ের ভ্যারিয়েন্ট আগেই আছে";
    if (v.isActive !== false) combos.add(combo);
    if (v.compareAtPrice !== undefined && v.compareAtPrice !== null && v.compareAtPrice <= v.price) {
      errors[`variants.${i}.compareAtPrice`] = "আগের দাম বর্তমান দামের চেয়ে বেশি হতে হবে";
    }
  });
  return errors;
}

export function validateAttributes(attributes: readonly { key: string; valueType?: string; value: string }[]): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  attributes.forEach((a, i) => {
    if (seen.has(a.key)) errors[`attributes.${i}.key`] = "একই বৈশিষ্ট্য দুবার দেওয়া যাবে না";
    seen.add(a.key);
    if (a.valueType === "NUMBER" && !Number.isFinite(Number(a.value))) errors[`attributes.${i}.value`] = "সংখ্যা দিতে হবে";
    if (a.valueType === "BOOLEAN" && a.value !== "true" && a.value !== "false") errors[`attributes.${i}.value`] = "true অথবা false দিন";
  });
  return errors;
}

export function validateCompareAt(price: number | undefined, compareAtPrice: number | null | undefined): Record<string, string> {
  if (price === undefined || compareAtPrice === undefined || compareAtPrice === null) return {};
  return compareAtPrice > price ? {} : { compareAtPrice: "আগের দাম বর্তমান দামের চেয়ে বেশি হতে হবে" };
}

export interface PublishCheckInput {
  name: string;
  price: number;
  imageCount: number;
  hasOptions: boolean;
  activeVariantCount: number;
  categoryActive: boolean;
}

/** What a product needs before it can go live. */
export function publishErrors(p: PublishCheckInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!p.name.trim()) errors.name = "নাম দিন";
  if (p.imageCount === 0) errors.images = "প্রকাশের আগে অন্তত একটি ছবি যোগ করুন";
  if (p.hasOptions && p.activeVariantCount === 0) errors.variants = "প্রকাশের আগে অন্তত একটি সক্রিয় ভ্যারিয়েন্ট দিন";
  if (!p.hasOptions && p.price <= 0) errors.price = "দাম শূন্যের বেশি হতে হবে";
  if (!p.categoryActive) errors.categoryId = "ক্যাটাগরিটি নিষ্ক্রিয়";
  return errors;
}
