/*
 * Picks every product the homepage features, in one place, so the hero slides,
 * category covers and promo tiles never show the same photo twice.
 */
import { discountPercent } from "@/lib/format";
import { getAllCategories, getAllProducts, getTopCategories } from "@/services/catalog.service";
import type { Category, Product } from "@/types";

/** Category slugs of a family: top-level categories (with their subcategories) or single categories. */
type Family = { roots: string[]; withChildren: boolean };
const family = (...roots: string[]): Family => ({ roots, withChildren: true });

/** Resolves family slugs to the ids of the live category list (API ids differ from the sample data ids). */
function familyIds({ roots, withChildren }: Family, categories: Category[]): string[] {
  const rootIds = categories.filter((c) => roots.includes(c.slug)).map((c) => c.id);
  return withChildren ? [...rootIds, ...categories.filter((c) => c.parentId && rootIds.includes(c.parentId)).map((c) => c.id)] : rootIds;
}

export type ShowcaseKey = "gadgets" | "fashion" | "home" | "beauty" | "kitchen" | "sports" | "accessories";

const FAMILIES: Record<ShowcaseKey, { family: Family; href: string }> = {
  gadgets: { family: family("electronics"), href: "/category/electronics" },
  fashion: { family: family("fashion"), href: "/category/fashion" },
  home: { family: family("home-living", "home-decor"), href: "/category/home-living" },
  beauty: { family: family("beauty"), href: "/category/beauty" },
  kitchen: { family: family("kitchen"), href: "/category/kitchen" },
  sports: { family: family("sports"), href: "/category/sports" },
  accessories: { family: { roots: ["fashion", "gifts"], withChildren: false }, href: "/category/fashion" },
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
  const [products, topCategories, allCategories] = await Promise.all([getAllProducts(), getTopCategories(), getAllCategories()]);
  const covers = new Set(topCategories.map((c) => c.image));
  const ranked = products
    .filter((p) => p.images.length > 0 && !covers.has(p.images[0]))
    .sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);
  const used = new Set<string>();

  const build = (key: ShowcaseKey): ShowcaseItem[] => {
    const { family: keyFamily, href } = FAMILIES[key];
    const categoryIds = familyIds(keyFamily, allCategories);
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
