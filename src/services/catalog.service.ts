/*
 * Catalog data access. Components call these functions only.
 *
 * Production (NEXT_PUBLIC_APP_MODE=production): the NestJS API through src/lib/api/catalog.ts (cached with
 * cacheTag/cacheLife, invalidated by POST /api/revalidate). No sample data: without API_INTERNAL_URL the
 * catalogue is empty (logged); API failures go to the route error boundary.
 *
 * Demo (default): the DummyJSON feed (services/remote/dummyjson.ts), falling back to the bundled mock
 * catalogue so previews still render.
 */
import { unstable_rethrow } from "next/navigation";
import { createBreaker } from "@/lib/circuit-breaker";
import { IS_DEMO } from "@/config/app-mode";
import { CATEGORIES, TOP_CATEGORIES } from "@/data/categories";
import { PRODUCTS } from "@/data/products";
import { REVIEWS } from "@/data/reviews";
import { matchesText } from "@/lib/product-query";
import * as api from "@/lib/api/catalog";
import { fetchRemoteCatalog, OTHER_BRAND_ID } from "@/services/remote/dummyjson";
import type { Brand, Category, Product, Review } from "@/types";

interface Catalog {
  products: Product[];
  reviews: Review[];
}

let warnedNoBackend = false;

/** Production without API_INTERNAL_URL: empty catalogue, logged once, never replaced with sample data. */
function backendConfigured(): boolean {
  if (api.isApiConfigured()) return true;
  if (!warnedNoBackend) {
    warnedNoBackend = true;
    console.error("[catalog] NEXT_PUBLIC_APP_MODE=production but API_INTERNAL_URL is not set: serving an EMPTY catalogue (no sample data).");
  }
  return false;
}

// Demo feed: a feed that fails is not called again for 30s, so one outage cannot make every request wait for the timeout.
const feedBreaker = createBreaker({
  cooldownMs: 30_000,
  onOpen: (error) => console.error("[catalog] Feed failed; skipping it for 30s:", error instanceof Error ? error.message : error),
});

async function loadDemoCatalog(): Promise<Catalog> {
  try {
    return await feedBreaker.run(fetchRemoteCatalog);
  } catch (error) {
    unstable_rethrow(error); // never swallow framework control flow (prerender aborts, redirects, not-found)
    // Demo mode only: keep the preview usable, but never silently.
    if (!feedBreaker.isOpen) console.error("[catalog] Demo feed unavailable, using bundled sample data:", error);
    return { products: PRODUCTS, reviews: REVIEWS };
  }
}

async function activeProducts(): Promise<Product[]> {
  if (!IS_DEMO) return backendConfigured() ? (await api.listProducts()).filter((p) => p.isActive) : [];
  const { products } = await loadDemoCatalog();
  return products.filter((p) => p.isActive);
}

async function categoryList(): Promise<Category[]> {
  if (!IS_DEMO) return backendConfigured() ? api.listCategories() : [];
  return CATEGORIES;
}

/** Brands are derived from the products, so every brand in the catalogue is listed (demo). */
function brandsFrom(products: Product[]): Brand[] {
  const byId = new Map<string, { brand: Brand; count: number }>();
  for (const product of products) {
    if (!product.brandId) continue;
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

const familyIds = (categoryId: string, all: Category[]) => new Set([categoryId, ...all.filter((c) => c.parentId === categoryId).map((c) => c.id)]);

/**
 * Give each category without its own image the photo of its best-rated product (subcategories included).
 * A category with no products keeps its own image.
 */
function withCategoryImages(categories: Category[], all: Category[], products: Product[]): Category[] {
  return categories.map((category) => {
    if (!IS_DEMO && category.image) return category; // production: the admin-set image wins
    const ids = familyIds(category.id, all);
    const best = products
      .filter((p) => ids.has(p.categoryId) && p.images.length > 0)
      .sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount)[0];
    return best ? { ...category, image: best.images[0] } : category;
  });
}

export async function getTopCategories(): Promise<Category[]> {
  const [all, products] = await Promise.all([categoryList(), activeProducts()]);
  const top = IS_DEMO ? TOP_CATEGORIES : all.filter((c) => !c.parentId);
  return withCategoryImages(top, all, products);
}

export async function getAllCategories(): Promise<Category[]> {
  const [all, products] = await Promise.all([categoryList(), activeProducts()]);
  return withCategoryImages(all, all, products);
}

export async function getCategoryBySlug(slug: string): Promise<Category | undefined> {
  return (await categoryList()).find((c) => c.slug === slug);
}

export async function getCategoryById(id: string): Promise<Category | undefined> {
  return (await categoryList()).find((c) => c.id === id);
}

export async function getBrands(): Promise<Brand[]> {
  if (!IS_DEMO) return backendConfigured() ? api.listBrands() : [];
  return brandsFrom(await activeProducts());
}

export async function getFeaturedBrands(): Promise<Brand[]> {
  if (!IS_DEMO) {
    const brands = await getBrands();
    const featured = brands.filter((b) => b.isFeatured);
    return (featured.length > 0 ? featured : brands).slice(0, 5).map((brand) => ({ ...brand, isFeatured: true }));
  }
  return brandsFrom(await activeProducts())
    .filter((brand) => brand.id !== OTHER_BRAND_ID)
    .slice(0, 5)
    .map((brand) => ({ ...brand, isFeatured: true }));
}

export function getAllProducts(): Promise<Product[]> {
  return activeProducts();
}

export async function getProductBySlug(slug: string): Promise<Product | undefined> {
  if (!IS_DEMO) {
    if (!backendConfigured()) return undefined;
    const product = await api.getProduct(slug);
    return product && product.isActive ? product : undefined;
  }
  return (await activeProducts()).find((p) => p.slug === slug);
}

/** Products in a category, including those in its subcategories. */
export async function getProductsByCategory(categoryId: string): Promise<Product[]> {
  if (!IS_DEMO) {
    if (!backendConfigured()) return [];
    const all = await categoryList();
    const category = all.find((c) => c.id === categoryId);
    if (!category) return [];
    // The API's category filter includes subcategories (contract); filter again by family to be safe.
    const ids = familyIds(categoryId, all);
    return (await api.listProducts({ category: category.slug })).filter((p) => p.isActive && (ids.has(p.categoryId) || !p.categoryId));
  }
  const ids = familyIds(categoryId, CATEGORIES);
  return (await activeProducts()).filter((p) => ids.has(p.categoryId));
}

/** Products flagged for the homepage, sorted by a named collection. */
export type ProductCollection = "trending" | "bestSelling" | "newArrivals" | "flashSale" | "featured";

export async function getProductCollection(collection: ProductCollection, limit = 8): Promise<Product[]> {
  if (!IS_DEMO && collection === "flashSale") {
    // Production: the flash-sale products are the active campaign's, never inferred from compare-at prices.
    if (!backendConfigured()) return [];
    const { flashSale } = await api.getActiveCampaigns();
    return (flashSale?.products ?? []).filter((p) => p.isActive).slice(0, limit);
  }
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
  if (!IS_DEMO) {
    const q = query.trim();
    if (!q || !backendConfigured()) return [];
    return (await api.listProducts({ q })).filter((p) => p.isActive);
  }
  return (await activeProducts()).filter((p) => matchesText(p, query));
}

/** Reviews of one product, newest first. Pass the slug in production (the API addresses products by slug). */
export async function getProductReviews(productId: string, slug?: string): Promise<Review[]> {
  if (!IS_DEMO) {
    if (!slug || !backendConfigured()) return [];
    return api.listReviews(slug, productId);
  }
  const { reviews } = await loadDemoCatalog();
  return reviews.filter((r) => r.productId === productId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Other active products in the same category (or parent category), best rated first. */
export async function getRelatedProducts(product: Product, limit = 5): Promise<Product[]> {
  if (!IS_DEMO) {
    if (!backendConfigured()) return [];
    return (await api.getRelated(product.slug)).filter((p) => p.isActive && p.id !== product.id).slice(0, limit);
  }
  const category = CATEGORIES.find((c) => c.id === product.categoryId);
  const family = new Set([product.categoryId, category?.parentId ?? "", ...CATEGORIES.filter((c) => c.parentId === product.categoryId).map((c) => c.id)]);
  return (await activeProducts())
    .filter((p) => p.id !== product.id && family.has(p.categoryId))
    .sort((a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount)
    .slice(0, limit);
}

/** Header search dropdown (`/api/search/suggestions`). */
export async function getSearchSuggestions(q: string): Promise<{ products: Array<{ slug: string; name: string; image?: string; price?: number }>; categories: Array<{ slug: string; name: string }> }> {
  if (!IS_DEMO) return backendConfigured() ? api.getSuggestions(q) : { products: [], categories: [] };
  const [products, categories] = await Promise.all([searchProducts(q), getAllCategories()]);
  const needle = q.toLowerCase();
  return {
    products: products.slice(0, 5).map((p) => ({ slug: p.slug, name: p.name, image: p.images[0], price: p.price })),
    categories: categories
      .filter((c) => c.name.toLowerCase().includes(needle) || c.nameEn.toLowerCase().includes(needle))
      .slice(0, 4)
      .map((c) => ({ slug: c.slug, name: c.name })),
  };
}
