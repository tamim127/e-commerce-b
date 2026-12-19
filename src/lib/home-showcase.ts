/*
 * Picks every product the homepage features, in one place, so the hero slides,
 * category covers and promo tiles never show the same photo twice.
 */
import { CATEGORIES } from "@/data/categories";
import { discountPercent } from "@/lib/format";
import { getAllProducts, getTopCategories } from "@/services/catalog.service";
import type { Product } from "@/types";

/** A top-level category plus its subcategories. */
const family = (...roots: string[]) =>
  roots.flatMap((root) => [root, ...CATEGORIES.filter((c) => c.parentId === root).map((c) => c.id)]);

export type ShowcaseKey = "gadgets" | "fashion" | "home" | "beauty" | "kitchen" | "sports" | "accessories";

const FAMILIES: Record<ShowcaseKey, { categoryIds: string[]; href: string }> = {
  gadgets: { categoryIds: family("electronics"), href: "/category/electronics" },
  fashion: { categoryIds: family("fashion"), href: "/category/fashion" },
  home: { categoryIds: family("home-living", "home-decor"), href: "/category/home-living" },
  beauty: { categoryIds: family("beauty"), href: "/category/beauty" },
  kitchen: { categoryIds: family("kitchen"), href: "/category/kitchen" },
  sports: { categoryIds: family("sports"), href: "/category/sports" },
  accessories: { categoryIds: ["fashion", "gifts"], href: "/category/fashion" },
};

const HERO_ORDER: ShowcaseKey[] = ["gadgets", "fashion", "home", "beauty"];
const BENTO_ORDER: ShowcaseKey[] = ["home", "kitchen", "sports", "accessories"];

export interface ShowcaseItem {
  key: ShowcaseKey;
  href: string;
  product: Product;
  /** Number of products in the family. */
  count: number;
  /** Highest real discount in the family, in percent (0 when nothing is discounted). */
  maxDiscount: number;
}

export async function getHomeShowcase(): Promise<{ hero: ShowcaseItem[]; bento: ShowcaseItem[] }> {
  const [products, topCategories] = await Promise.all([getAllProducts(), getTopCategories()]);
  const covers = new Set(topCategories.map((c) => c.image));
  const ranked = products
    .filter((p) => p.images.length > 0 && !covers.has(p.images[0]))
    .sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
  const used = new Set<string>();

  const build = (key: ShowcaseKey): ShowcaseItem[] => {
    const { categoryIds, href } = FAMILIES[key];
    const product = ranked.find((p) => !used.has(p.id) && categoryIds.includes(p.categoryId));
    if (!product) return [];
    used.add(product.id);
    const members = products.filter((p) => categoryIds.includes(p.categoryId));
    const maxDiscount = Math.max(0, ...members.map((p) => discountPercent(p.price, p.compareAtPrice)));
    return [{ key, href, product, count: members.length, maxDiscount }];
  };

  const hero = HERO_ORDER.flatMap(build);
  const bento = BENTO_ORDER.flatMap(build);
  return { hero, bento };
}
