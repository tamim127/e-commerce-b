/*
 * Catalog data access. Components call these functions only.
 *
 * Source: the DummyJSON API (see services/remote/dummyjson.ts). If it cannot be
 * reached, the bundled mock catalogue is used so pages still render. Swapping in
 * the NestJS API later means changing loadCatalog() only.
 */
import { CATEGORIES, TOP_CATEGORIES } from "@/data/categories";
import { PRODUCTS } from "@/data/products";
import { REVIEWS } from "@/data/reviews";
import { matchesText } from "@/lib/product-query";
import { fetchRemoteCatalog, OTHER_BRAND_ID } from "@/services/remote/dummyjson";
import type { Brand, Category, Product, Review } from "@/types";

interface Catalog {
  products: Product[];
  reviews: Review[];
}

async function loadCatalog(): Promise<Catalog> {
  try {
    const remote = await fetchRemoteCatalog();
    if (remote.products.length > 0) return remote;
  } catch {
    // Network or API failure: fall back to the bundled data below.
  }
  return { products: PRODUCTS, reviews: REVIEWS };
}

async function activeProducts(): Promise<Product[]> {
  const { products } = await loadCatalog();
  return products.filter((p) => p.isActive);
}

/** Brands are derived from the products, so every brand in the catalogue is listed. */
function brandsFrom(products: Product[]): Brand[] {
  const byId = new Map<string, { brand: Brand; count: number }>();
  for (const product of products) {
    const entry = byId.get(product.brandId);
    if (entry) {
      entry.count += 1;
    } else {
      byId.set(product.brandId, {
        count: 1,
        brand: { id: product.brandId, slug: product.brandId, name: product.brandName, logo: product.images[0], isFeatured: false },
      });
    }
  }
  return [...byId.values()].sort((a, b) => b.count - a.count).map((entry) => entry.brand);
}

/**
 * Give each category the photo of its best-rated product (subcategories included).
 * A category with no products keeps its bundled image.
 */
function withCategoryImages(categories: Category[], products: Product[]): Category[] {
  return categories.map((category) => {
    const ids = new Set([category.id, ...CATEGORIES.filter((c) => c.parentId === category.id).map((c) => c.id)]);
    const best = products
      .filter((p) => ids.has(p.categoryId) && p.images.length > 0)
      .sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount)[0];
    return best ? { ...category, image: best.images[0] } : category;
  });
}

export async function getTopCategories(): Promise<Category[]> {
  return withCategoryImages(TOP_CATEGORIES, await activeProducts());
}

export async function getAllCategories(): Promise<Category[]> {
  return withCategoryImages(CATEGORIES, await activeProducts());
}

export function getCategoryBySlug(slug: string): Promise<Category | undefined> {
  return Promise.resolve(CATEGORIES.find((c) => c.slug === slug));
}

export async function getBrands(): Promise<Brand[]> {
  return brandsFrom(await activeProducts());
}

export async function getFeaturedBrands(): Promise<Brand[]> {
  return brandsFrom(await activeProducts())
    .filter((brand) => brand.id !== OTHER_BRAND_ID)
    .slice(0, 5)
    .map((brand) => ({ ...brand, isFeatured: true }));
}

export function getAllProducts(): Promise<Product[]> {
  return activeProducts();
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  return (await activeProducts()).find((p) => p.slug === slug);
}

/** Products in a category, including those in its subcategories. */
export async function getProductsByCategory(categoryId: string): Promise<Product[]> {
  const ids = new Set([categoryId, ...CATEGORIES.filter((c) => c.parentId === categoryId).map((c) => c.id)]);
  return (await activeProducts()).filter((p) => ids.has(p.categoryId));
}

/** Products flagged for the homepage, sorted by a named collection. */
export type ProductCollection = "trending" | "bestSelling" | "newArrivals" | "flashSale" | "featured";

export async function getProductCollection(collection: ProductCollection, limit = 8): Promise<Product[]> {
  const active = await activeProducts();
  const sorted = (() => {
    switch (collection) {
      case "trending":
        return [...active].sort((a, b) => b.rating * Math.log10(b.reviewsCount + 10) - a.rating * Math.log10(a.reviewsCount + 10));
      case "bestSelling":
        return [...active].sort((a, b) => b.reviewsCount - a.reviewsCount);
      case "newArrivals":
        return [...active].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      case "flashSale":
        return active.filter((p) => p.compareAtPrice).sort((a, b) => (b.compareAtPrice ?? 0) / b.price - (a.compareAtPrice ?? 0) / a.price);
      case "featured":
        return active.filter((p) => p.isFeatured);
    }
  })();
  return sorted.slice(0, limit);
}

export async function searchProducts(query: string): Promise<Product[]> {
  return (await activeProducts()).filter((p) => matchesText(p, query));
}

export async function getProductReviews(productId: string): Promise<Review[]> {
  const { reviews } = await loadCatalog();
  return reviews.filter((r) => r.productId === productId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Other active products in the same category (or parent category), best rated first. */
export async function getRelatedProducts(product: Product, limit = 5): Promise<Product[]> {
  const category = CATEGORIES.find((c) => c.id === product.categoryId);
  const familyIds = new Set([product.categoryId, category?.parentId ?? "", ...CATEGORIES.filter((c) => c.parentId === product.categoryId).map((c) => c.id)]);
  return (await activeProducts())
    .filter((p) => p.id !== product.id && familyIds.has(p.categoryId))
    .sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount)
    .slice(0, limit);
}

