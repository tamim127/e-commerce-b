/*
 * Data for the desktop mega menu: for every top-level category, its subcategories
 * with product counts and its best-rated products. Built on the server so the
 * client menu receives only what it renders.
 */
import { discountPercent } from "@/lib/format";
import { getAllCategories, getAllProducts } from "@/services/catalog.service";
import type { Category } from "@/types";

export interface MegaProduct {
  slug: string;
  name: string;
  image: string;
  price: number;
  compareAtPrice?: number;
  discount: number;
}

export interface MegaSubcategory {
  nameEn?: string;
  id: string;
  slug: string;
  name: string;
  count: number;
}

export interface MegaCategory {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  count: number;
  subcategories: MegaSubcategory[];
  products: MegaProduct[];
}

/** Products shown per category. The menu shows four, or five on very wide screens. */
const PRODUCTS_PER_CATEGORY = 5;

export async function getMegaMenuData(topCategories: Category[]): Promise<MegaCategory[]> {
  // Subcategories come from the same source as the products (API in production, sample data in demo), so ids match.
  const [products, allCategories] = await Promise.all([getAllProducts(), getAllCategories()]);

  return topCategories.map((category) => {
    const subs = allCategories.filter((c) => c.parentId === category.id);
    const familyIds = new Set([category.id, ...subs.map((s) => s.id)]);
    const members = products.filter((p) => familyIds.has(p.categoryId));
    const ranked = members
      .filter((p) => p.images.length > 0)
      .sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount);

    return {
      id: category.id,
      slug: category.slug,
      name: category.name,
      nameEn: category.nameEn,
      count: members.length,
      subcategories: subs.map((sub) => ({
        id: sub.id,
        slug: sub.slug,
        name: sub.name,
        nameEn: sub.nameEn,
        count: products.filter((p) => p.categoryId === sub.id).length,
      })),
      products: ranked.slice(0, PRODUCTS_PER_CATEGORY).map((p) => ({
        slug: p.slug,
        name: p.name,
        image: p.images[0],
        price: p.price,
        // During a sale the struck price is the list price (price before the sale), never the compare-at price.
        compareAtPrice: p.sale ? p.sale.listPrice : p.compareAtPrice,
        discount: discountPercent(p.price, p.sale ? p.sale.listPrice : p.compareAtPrice),
      })),
    };
  });
}
