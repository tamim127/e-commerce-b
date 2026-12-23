import { AppError } from "@/common/contracts";
import { SLUG_RE, type HomeSectionType } from "./dto/content.dto";

export const PRODUCT_SOURCES = ["featured", "new", "bestseller", "deals", "category", "manual"] as const;
export type ProductSource = (typeof PRODUCT_SOURCES)[number];

export type HomeSectionConfig =
  | { source: ProductSource; categorySlug?: string; productIds?: string[]; limit: number }
  | { categorySlugs?: string[]; limit: number }
  | { body: string };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fail(message: string): never {
  throw new AppError(400, "VALIDATION_FAILED", message, { fieldErrors: { config: message } });
}

function limitOf(raw: unknown, max: number): number {
  if (raw === undefined || raw === null) return Math.min(8, max);
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > max) fail(`সংখ্যা ১ থেকে ${max} এর মধ্যে দিন।`);
  return n;
}

/** Validates and normalises a home section's `config` for its type; unknown keys are dropped. */
export function normaliseHomeSectionConfig(type: HomeSectionType, raw: Record<string, unknown>): HomeSectionConfig {
  if (type === "RICH_TEXT") {
    if (typeof raw.body !== "string" || raw.body.trim() === "") fail("লেখা দিন।");
    if (raw.body.length > 5000) fail("লেখা ৫০০০ অক্ষরের মধ্যে রাখুন।");
    return { body: raw.body.trim() };
  }
  if (type === "CATEGORY_GRID") {
    const slugs = raw.categorySlugs;
    if (
      slugs !== undefined &&
      (!Array.isArray(slugs) || slugs.length > 24 || !slugs.every((s) => typeof s === "string" && SLUG_RE.test(s)))
    ) {
      fail("সঠিক ক্যাটাগরি বেছে নিন।");
    }
    return { categorySlugs: slugs as string[] | undefined, limit: limitOf(raw.limit, 24) };
  }
  // PRODUCT_LIST
  const source = raw.source;
  if (typeof source !== "string" || !(PRODUCT_SOURCES as readonly string[]).includes(source)) fail("পণ্যের উৎস বেছে নিন।");
  const out: { source: ProductSource; categorySlug?: string; productIds?: string[]; limit: number } = {
    source: source as ProductSource,
    limit: limitOf(raw.limit, 24),
  };
  if (source === "category") {
    if (typeof raw.categorySlug !== "string" || !SLUG_RE.test(raw.categorySlug)) fail("ক্যাটাগরি বেছে নিন।");
    out.categorySlug = raw.categorySlug;
  }
  if (source === "manual") {
    const ids = raw.productIds;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 24 || !ids.every((id) => typeof id === "string" && UUID_RE.test(id))) {
      fail("অন্তত একটি পণ্য বেছে নিন (সর্বোচ্চ ২৪টি)।");
    }
    out.productIds = ids as string[];
  }
  return out;
}

/** A banner is live when active and `now` is inside its optional [startsAt, endsAt) window. */
export function isBannerLive(b: { active: boolean; startsAt: Date | null; endsAt: Date | null }, now: Date): boolean {
  if (!b.active) return false;
  if (b.startsAt && b.startsAt > now) return false;
  if (b.endsAt && b.endsAt <= now) return false;
  return true;
}
