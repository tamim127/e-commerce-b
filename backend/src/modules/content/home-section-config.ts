import { AppError } from "@/common/contracts";
import { SLUG_RE, type HomeSectionType } from "./dto/content.dto";

export const PRODUCT_SOURCES = ["featured", "new", "bestseller", "deals", "category", "manual"] as const;
export type ProductSource = (typeof PRODUCT_SOURCES)[number];

/** Built-in storefront blocks the owner can reorder, hide and re-word (the storefront renders them). */
export const BUILTIN_BLOCKS = [
  "saleHero",
  "hero",
  "trust",
  "categories",
  "todayDeal",
  "flashSale",
  "showcase",
  "bento",
  "brands",
  "recentlyViewed",
  "newsletter",
] as const;
export type BuiltinBlock = (typeof BUILTIN_BLOCKS)[number];

/** Default home layout: key, Bengali name shown in the admin, block. Same order as the storefront before the builder. */
export const DEFAULT_HOME_LAYOUT: ReadonlyArray<{ key: string; title: string; block: BuiltinBlock }> = [
  { key: "sale-hero", title: "সেল ব্যানার (চলমান সেলের সময়)", block: "saleHero" },
  { key: "hero", title: "হিরো স্লাইডার", block: "hero" },
  { key: "trust-bar", title: "সুবিধার তালিকা", block: "trust" },
  { key: "featured-categories", title: "ক্যাটাগরি", block: "categories" },
  { key: "today-deal", title: "আজকের ডিল", block: "todayDeal" },
  { key: "flash-sale", title: "ফ্ল্যাশ সেল", block: "flashSale" },
  { key: "product-showcase", title: "আপনার জন্য বাছাই করা", block: "showcase" },
  { key: "bento-promos", title: "প্রোমো টাইল", block: "bento" },
  { key: "featured-brands", title: "ব্র্যান্ড", block: "brands" },
  { key: "recently-viewed", title: "সম্প্রতি দেখা পণ্য", block: "recentlyViewed" },
  { key: "newsletter", title: "নিউজলেটার", block: "newsletter" },
];

export const TRUST_ICONS = ["truck", "wallet", "rotate", "headset", "shield", "gift", "clock", "star"] as const;

export interface TrustItem {
  icon: (typeof TRUST_ICONS)[number];
  title: string;
  titleEn: string | null;
  text: string | null;
  textEn: string | null;
}

export interface BuiltinConfig {
  block: BuiltinBlock;
  heading: string | null;
  headingEn: string | null;
  body: string | null;
  bodyEn: string | null;
  items: TrustItem[];
}

export interface PromoBannerConfig {
  imageUrl: string;
  mobileImageUrl: string | null;
  linkUrl: string | null;
  heading: string | null;
  headingEn: string | null;
  text: string | null;
  textEn: string | null;
  ctaLabel: string | null;
  ctaLabelEn: string | null;
  align: "left" | "center";
  theme: "dark" | "light";
}

export type HomeSectionConfig =
  | { source: ProductSource; categorySlug?: string; productIds?: string[]; limit: number }
  | { categorySlugs?: string[]; limit: number }
  | { body: string; bodyEn: string | null }
  | BuiltinConfig
  | PromoBannerConfig;

const IMAGE_URL = /^(https?:\/\/\S+|\/media\/\S+)$/;
const LINK = /^(\/(?!\/)\S*|https?:\/\/\S+)$/;

/** Optional trimmed text up to `max` characters; empty becomes null. */
function optText(raw: unknown, max: number, label: string): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") fail(`${label}: লেখা দিন।`);
  const v = raw.trim();
  if (v === "") return null;
  if (v.length > max) fail(`${label}: ${max} অক্ষরের মধ্যে রাখুন।`);
  return v;
}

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
    return { body: raw.body.trim(), bodyEn: optText(raw.bodyEn, 5000, "ইংরেজি লেখা") };
  }
  if (type === "BUILTIN") {
    const block = raw.block;
    if (typeof block !== "string" || !(BUILTIN_BLOCKS as readonly string[]).includes(block)) fail("সেকশনের অংশ বেছে নিন।");
    const items: TrustItem[] = [];
    if (raw.items !== undefined && raw.items !== null) {
      if (!Array.isArray(raw.items) || raw.items.length > 6) fail("সর্বোচ্চ ৬টি সুবিধা দিন।");
      for (const it of raw.items as unknown[]) {
        const o = it && typeof it === "object" ? (it as Record<string, unknown>) : {};
        const icon =
          typeof o.icon === "string" && (TRUST_ICONS as readonly string[]).includes(o.icon) ? (o.icon as TrustItem["icon"]) : "star";
        const title = optText(o.title, 60, "সুবিধার শিরোনাম");
        if (!title) fail("প্রতিটি সুবিধার শিরোনাম দিন।");
        items.push({
          icon,
          title,
          titleEn: optText(o.titleEn, 60, "ইংরেজি শিরোনাম"),
          text: optText(o.text, 120, "বিবরণ"),
          textEn: optText(o.textEn, 120, "ইংরেজি বিবরণ"),
        });
      }
    }
    return {
      block: block as BuiltinBlock,
      heading: optText(raw.heading, 120, "শিরোনাম"),
      headingEn: optText(raw.headingEn, 120, "ইংরেজি শিরোনাম"),
      body: optText(raw.body, 400, "বিবরণ"),
      bodyEn: optText(raw.bodyEn, 400, "ইংরেজি বিবরণ"),
      items,
    };
  }
  if (type === "PROMO_BANNER") {
    if (typeof raw.imageUrl !== "string" || !IMAGE_URL.test(raw.imageUrl.trim())) fail("ব্যানারের ছবি আপলোড করুন।");
    const mobile = optText(raw.mobileImageUrl, 500, "মোবাইল ছবি");
    if (mobile && !IMAGE_URL.test(mobile)) fail("সঠিক মোবাইল ছবি দিন।");
    const link = optText(raw.linkUrl, 500, "লিংক");
    if (link && !LINK.test(link)) fail("লিংক / দিয়ে বা https:// দিয়ে শুরু করুন।");
    return {
      imageUrl: raw.imageUrl.trim(),
      mobileImageUrl: mobile,
      linkUrl: link,
      heading: optText(raw.heading, 120, "শিরোনাম"),
      headingEn: optText(raw.headingEn, 120, "ইংরেজি শিরোনাম"),
      text: optText(raw.text, 300, "লেখা"),
      textEn: optText(raw.textEn, 300, "ইংরেজি লেখা"),
      ctaLabel: optText(raw.ctaLabel, 40, "বোতামের লেখা"),
      ctaLabelEn: optText(raw.ctaLabelEn, 40, "ইংরেজি বোতামের লেখা"),
      align: raw.align === "center" ? "center" : "left",
      theme: raw.theme === "light" ? "light" : "dark",
    };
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
