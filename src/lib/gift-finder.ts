/**
 * Gift finder (#13): a short quiz whose answers live in the URL (?who=&budget=&occasion=&interest=), so every
 * step works without JavaScript, can be shared, and is reset by the back button.
 *
 * Honesty rules: results are a filtered, sorted list of real catalogue products (price, stock and rating are the
 * API/catalogue values). The recipient only changes the order of suggestions when no category is chosen; the
 * occasion changes the wording, not the list. Nothing here claims personal knowledge of the buyer.
 *
 * Pure module (no React, no I/O): unit tested in src/lib/gift-finder.test.ts.
 */
import type { Product } from "@/types";

export const GIFT_RESULT_LIMIT = 24;

export interface GiftOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

export const RECIPIENTS = [
  { value: "partner", label: "জীবনসঙ্গী", hint: "স্বামী বা স্ত্রী", preferred: ["beauty", "fashion", "gifts"] },
  { value: "parent", label: "বাবা-মা", hint: "মা, বাবা", preferred: ["home-living", "kitchen", "gifts"] },
  { value: "friend", label: "বন্ধু বা ভাইবোন", hint: "কাছের মানুষ", preferred: ["electronics", "gifts", "fashion"] },
  { value: "child", label: "শিশু", hint: "ছোট বাচ্চা বা কিশোর", preferred: ["baby-kids", "books", "sports"] },
  { value: "colleague", label: "সহকর্মী", hint: "অফিস বা পরিচিত", preferred: ["books", "gifts", "electronics"] },
  { value: "self", label: "নিজের জন্য", hint: "নিজেকে একটু আদর", preferred: ["electronics", "fashion", "beauty"] },
] as const satisfies ReadonlyArray<GiftOption<string> & { preferred: readonly string[] }>;

export const BUDGETS = [
  { value: "under-1000", label: "১০০০ টাকার নিচে", min: 0, max: 999 },
  { value: "1000-3000", label: "১০০০ – ৩০০০ টাকা", min: 1000, max: 3000 },
  { value: "3000-10000", label: "৩০০০ – ১০,০০০ টাকা", min: 3000, max: 10000 },
  { value: "over-10000", label: "১০,০০০ টাকার বেশি", min: 10000, max: Number.POSITIVE_INFINITY },
] as const;

export const OCCASIONS = [
  { value: "birthday", label: "জন্মদিন" },
  { value: "eid", label: "ঈদ" },
  { value: "boishakh", label: "পহেলা বৈশাখ" },
  { value: "anniversary", label: "বিবাহবার্ষিকী" },
  { value: "thanks", label: "ধন্যবাদ বা শুভেচ্ছা" },
  { value: "none", label: "কোনো বিশেষ উপলক্ষ নেই" },
] as const satisfies ReadonlyArray<GiftOption<string>>;

/** Interest = a top-level category group. `slugs` are top-level category slugs (subcategories are matched through their parent). */
export const INTERESTS = [
  { value: "any", label: "যেকোনো কিছু", slugs: [] as readonly string[] },
  { value: "fashion", label: "পোশাক ও জুতা", slugs: ["fashion"] },
  { value: "electronics", label: "গ্যাজেট", slugs: ["electronics"] },
  { value: "beauty", label: "সৌন্দর্য ও যত্ন", slugs: ["beauty"] },
  { value: "home", label: "ঘর সাজানো", slugs: ["home-living", "home-decor", "kitchen"] },
  { value: "gifts", label: "উপহার ও লাইফস্টাইল", slugs: ["gifts"] },
] as const;

export type GiftRecipient = (typeof RECIPIENTS)[number]["value"];
export type GiftBudget = (typeof BUDGETS)[number]["value"];
export type GiftOccasion = (typeof OCCASIONS)[number]["value"];
export type GiftInterest = (typeof INTERESTS)[number]["value"];

export interface GiftState {
  who?: GiftRecipient;
  budget?: GiftBudget;
  occasion?: GiftOccasion;
  interest: GiftInterest;
}

const pick = <T extends string>(options: ReadonlyArray<{ value: T }>, raw: unknown): T | undefined => {
  if (typeof raw !== "string") return undefined;
  return options.find((o) => o.value === raw)?.value;
};

/** Reads the four quiz answers from search params. Unknown or repeated values are ignored. */
export function parseGiftParams(raw: Record<string, string | string[] | undefined>): GiftState {
  const first = (key: string) => {
    const value = raw[key];
    return Array.isArray(value) ? value[0] : value;
  };
  return {
    who: pick(RECIPIENTS, first("who")),
    budget: pick(BUDGETS, first("budget")),
    occasion: pick(OCCASIONS, first("occasion")),
    interest: pick(INTERESTS, first("interest")) ?? "any",
  };
}

/** Builds the link for the quiz with one answer changed. `undefined` clears that answer. */
export function giftHref(state: GiftState, patch: Partial<Record<"who" | "budget" | "occasion" | "interest", string | undefined>>): string {
  const next: Record<string, string | undefined> = { who: state.who, budget: state.budget, occasion: state.occasion, interest: state.interest, ...patch };
  const params = new URLSearchParams();
  for (const key of ["who", "budget", "occasion", "interest"] as const) {
    const value = next[key];
    if (value && !(key === "interest" && value === "any")) params.set(key, value);
  }
  const query = params.toString();
  return query ? `/gift-finder?${query}` : "/gift-finder";
}

export function budgetRange(budget: GiftBudget): { min: number; max: number } {
  const found = BUDGETS.find((b) => b.value === budget);
  return found ? { min: found.min, max: found.max } : { min: 0, max: Number.POSITIVE_INFINITY };
}

/** Top-level category slug for a category, following parentId (categories is the catalogue list). */
export function topLevelSlug(categoryId: string, categories: ReadonlyArray<{ id: string; slug: string; parentId: string | null }>): string | undefined {
  const byId = new Map(categories.map((c) => [c.id, c]));
  let current = byId.get(categoryId);
  for (let depth = 0; current && current.parentId && depth < 5; depth += 1) {
    current = byId.get(current.parentId);
  }
  return current?.slug;
}

export interface GiftResults {
  products: Product[];
  /** Products matching the budget and interest before the limit is applied. */
  total: number;
}

/**
 * Products for the quiz answers. Only active, in-stock products with a usable price are considered. The budget
 * is applied to the product's current price. Order: products in the recipient's preferred groups first (only when
 * no interest group is chosen), then rating, then price (low to high).
 */
export function recommendGifts(
  products: readonly Product[],
  categories: ReadonlyArray<{ id: string; slug: string; parentId: string | null }>,
  state: GiftState,
  limit = GIFT_RESULT_LIMIT,
): GiftResults {
  const range = state.budget ? budgetRange(state.budget) : { min: 0, max: Number.POSITIVE_INFINITY };
  const interestSlugs: readonly string[] = INTERESTS.find((i) => i.value === state.interest)?.slugs ?? [];
  const preferred: readonly string[] = state.interest === "any" && state.who ? (RECIPIENTS.find((r) => r.value === state.who)?.preferred ?? []) : [];

  const scored = products
    .filter((p) => p.isActive && p.stock > 0 && Number.isFinite(p.price) && p.price > 0)
    .filter((p) => p.price >= range.min && p.price <= range.max)
    .map((p) => {
      const group = topLevelSlug(p.categoryId, categories) ?? "";
      return { product: p, group };
    })
    .filter(({ group }) => interestSlugs.length === 0 || interestSlugs.includes(group));

  const rank = (group: string) => {
    if (preferred.length === 0) return 0;
    const index = preferred.indexOf(group);
    return index === -1 ? preferred.length : index;
  };

  const sorted = [...scored].sort((a, b) => {
    const byGroup = rank(a.group) - rank(b.group);
    if (byGroup !== 0) return byGroup;
    if (b.product.rating !== a.product.rating) return b.product.rating - a.product.rating;
    return a.product.price - b.product.price;
  });

  return { products: sorted.slice(0, limit).map((s) => s.product), total: sorted.length };
}
