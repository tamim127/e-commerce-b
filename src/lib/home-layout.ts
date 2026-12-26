import type { HomeLayoutDto } from "@/lib/api/catalog";

/** Bengali + English text; English falls back to the owner's Bengali text when no translation was given. */
export interface Bi {
  bn: string;
  en: string;
}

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

export const TRUST_ICONS = ["truck", "wallet", "rotate", "headset", "shield", "gift", "clock", "star"] as const;
export type TrustIcon = (typeof TRUST_ICONS)[number];

export interface TrustItemView {
  icon: TrustIcon;
  title: Bi;
  text: Bi | null;
}

export type ProductSource = "featured" | "new" | "bestseller" | "deals" | "category" | "manual";

export type HomeBlock =
  | { kind: "builtin"; id: string; block: BuiltinBlock; heading: Bi | null; body: Bi | null; items: TrustItemView[] }
  | { kind: "products"; id: string; title: Bi; subtitle: Bi | null; source: ProductSource; categorySlug?: string; productIds?: string[]; limit: number }
  | { kind: "categories"; id: string; title: Bi; subtitle: Bi | null; categorySlugs?: string[]; limit: number }
  | { kind: "text"; id: string; title: Bi; body: Bi }
  | {
      kind: "promo";
      id: string;
      imageUrl: string;
      mobileImageUrl: string | null;
      linkUrl: string | null;
      heading: Bi | null;
      text: Bi | null;
      cta: Bi | null;
      align: "left" | "center";
      theme: "dark" | "light";
      alt: string;
    };

export interface HeroBannerView {
  id: string;
  title: Bi;
  subtitle: Bi | null;
  cta: Bi | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  linkUrl: string | null;
  alt: string;
}

export interface HomeLayout {
  banners: HeroBannerView[];
  /** Ordered blocks, or null when the owner has not set up the builder (the storefront uses its default order). */
  blocks: HomeBlock[] | null;
  /** Custom sections of a store without built-in blocks, shown after the default sections. */
  extras: HomeBlock[];
}

export const DEFAULT_ORDER: BuiltinBlock[] = [...BUILTIN_BLOCKS];

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);

/** Bilingual text from a Bengali value and an optional English value. */
export function bi(bn: unknown, en?: unknown): Bi | null {
  const b = str(bn);
  const e = str(en);
  if (!b && !e) return null;
  return { bn: b ?? e ?? "", en: e ?? b ?? "" };
}

function toBlock(s: HomeLayoutDto["sections"][number]): HomeBlock | null {
  const c = s.config ?? {};
  const title = bi(s.title, s.titleEn) ?? { bn: "", en: "" };
  const subtitle = bi(s.subtitle, s.subtitleEn);
  switch (s.type) {
    case "BUILTIN": {
      const block = c.block as BuiltinBlock;
      if (!(BUILTIN_BLOCKS as readonly string[]).includes(block)) return null;
      const items = Array.isArray(c.items)
        ? (c.items as Array<Record<string, unknown>>).flatMap((it) => {
            const t = bi(it.title, it.titleEn);
            if (!t) return [];
            const icon = (TRUST_ICONS as readonly string[]).includes(String(it.icon)) ? (it.icon as TrustIcon) : "star";
            return [{ icon, title: t, text: bi(it.text, it.textEn) }];
          })
        : [];
      return { kind: "builtin", id: s.id, block, heading: bi(c.heading, c.headingEn), body: bi(c.body, c.bodyEn), items };
    }
    case "PRODUCT_LIST":
      return {
        kind: "products",
        id: s.id,
        title,
        subtitle,
        source: (str(c.source) ?? "featured") as ProductSource,
        categorySlug: str(c.categorySlug) ?? undefined,
        productIds: Array.isArray(c.productIds) ? (c.productIds as string[]) : undefined,
        limit: typeof c.limit === "number" ? c.limit : 8,
      };
    case "CATEGORY_GRID":
      return {
        kind: "categories",
        id: s.id,
        title,
        subtitle,
        categorySlugs: Array.isArray(c.categorySlugs) ? (c.categorySlugs as string[]) : undefined,
        limit: typeof c.limit === "number" ? c.limit : 12,
      };
    case "RICH_TEXT": {
      const body = bi(c.body, c.bodyEn);
      return body ? { kind: "text", id: s.id, title, body } : null;
    }
    case "PROMO_BANNER": {
      const imageUrl = str(c.imageUrl);
      if (!imageUrl) return null;
      return {
        kind: "promo",
        id: s.id,
        imageUrl,
        mobileImageUrl: str(c.mobileImageUrl),
        linkUrl: str(c.linkUrl),
        heading: bi(c.heading, c.headingEn),
        text: bi(c.text, c.textEn),
        cta: bi(c.ctaLabel, c.ctaLabelEn),
        align: c.align === "center" ? "center" : "left",
        theme: c.theme === "light" ? "light" : "dark",
        alt: str(c.heading) ?? s.title,
      };
    }
    default:
      return null;
  }
}

export function toHomeLayout(dto: HomeLayoutDto | null): HomeLayout {
  if (!dto) return { banners: [], blocks: null, extras: [] };
  const banners: HeroBannerView[] = dto.heroBanners
    .filter((b) => str(b.imageUrl))
    .map((b) => ({
      id: b.id,
      title: bi(b.title, b.titleEn) ?? { bn: "", en: "" },
      subtitle: bi(b.subtitle, b.subtitleEn),
      cta: bi(b.ctaLabel, b.ctaLabelEn),
      imageUrl: b.imageUrl,
      mobileImageUrl: b.mobileImageUrl,
      linkUrl: b.linkUrl,
      alt: b.altText || b.title,
    }));
  const all = dto.sections.map(toBlock).filter((b): b is HomeBlock => b !== null);
  const hasBuiltins = all.some((b) => b.kind === "builtin");
  return hasBuiltins ? { banners, blocks: all, extras: [] } : { banners, blocks: null, extras: all };
}
