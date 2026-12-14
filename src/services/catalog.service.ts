/*
 * Catalog data access. Components call these functions only. When the NestJS
 * API is ready, replace the bodies with fetch() calls and keep the signatures.
 */
import { BRANDS } from "@/data/brands";
import { CATEGORIES, TOP_CATEGORIES } from "@/data/categories";
import { PRODUCTS } from "@/data/products";
import { matchesText } from "@/lib/product-query";
import { REVIEWS } from "@/data/reviews";
import type { Brand, Category, Product, Review } from "@/types";

export function getTopCategories(): Promise<Category[]> {
  return Promise.resolve(TOP_CATEGORIES);
}

export function getAllCategories(): Promise<Category[]> {
  return Promise.resolve(CATEGORIES);
}

export function getCategoryBySlug(slug: string): Promise<Category | undefined> {
  return Promise.resolve(CATEGORIES.find((c) => c.slug === slug));
}

export function getBrands(): Promise<Brand[]> {
  return Promise.resolve(BRANDS);
}

export function getFeaturedBrands(): Promise<Brand[]> {
  return Promise.resolve(BRANDS.filter((b) => b.isFeatured));
}

export function getAllProducts(): Promise<Product[]> {
  return Promise.resolve(PRODUCTS.filter((p) => p.isActive));
}

export function getProductBySlug(slug: string): Promise<Product | undefined> {
  return Promise.resolve(PRODUCTS.find((p) => p.slug === slug && p.isActive));
}

/** Products in a category, including those in its subcategories. */
export function getProductsByCategory(categoryId: string): Promise<Product[]> {
  const ids = new Set([categoryId, ...CATEGORIES.filter((c) => c.parentId === categoryId).map((c) => c.id)]);
  return Promise.resolve(PRODUCTS.filter((p) => p.isActive && ids.has(p.categoryId)));
}

/** Products flagged for the homepage, sorted by a named collection. */
export type ProductCollection = "trending" | "bestSelling" | "newArrivals" | "flashSale" | "featured";

export function getProductCollection(collection: ProductCollection, limit = 8): Promise<Product[]> {
  const active = PRODUCTS.filter((p) => p.isActive);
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
  return Promise.resolve(sorted.slice(0, limit));
}

export function searchProducts(query: string): Promise<Product[]> {
  return Promise.resolve(PRODUCTS.filter((p) => p.isActive && matchesText(p, query)));
}

export function getProductReviews(productId: string): Promise<Review[]> {
  return Promise.resolve(REVIEWS.filter((r) => r.productId === productId).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
}

/** Other active products in the same category (or parent category), best rated first. */
export function getRelatedProducts(product: Product, limit = 5): Promise<Product[]> {
  const category = CATEGORIES.find((c) => c.id === product.categoryId);
  const familyIds = new Set([product.categoryId, category?.parentId ?? "", ...CATEGORIES.filter((c) => c.parentId === product.categoryId).map((c) => c.id)]);
  const related = PRODUCTS.filter((p) => p.isActive && p.id !== product.id && familyIds.has(p.categoryId))
    .sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount)
    .slice(0, limit);
  return Promise.resolve(related);
}
