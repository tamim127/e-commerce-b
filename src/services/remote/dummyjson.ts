/*
 * Free product source: https://dummyjson.com (no API key, public data).
 * The response is mapped onto our Product and Review types, so the UI never
 * sees the vendor's shape. Prices arrive in USD and are converted to Taka.
 */
import { cacheLife } from "next/cache";
import { ENV } from "@/config/env";
import { PRODUCT_DESCRIPTIONS_BN } from "@/data/product-descriptions-bn";
import { PRODUCT_NAMES_BN } from "@/data/product-names-bn";
import type { Product, ProductAttribute, Review } from "@/types";

// DEMO_FEED_URL lets tests point the demo feed at a local fixture server. Demo mode only; production never reads this.
const BASE_URL = ENV.demoFeedUrl ?? "https://dummyjson.com";

/** Placeholder rate. Replace with a live rate or a fixed business rate before launch. */
export const USD_TO_BDT = 120;

/** Brand id shared by products that arrive without a brand. */
export const OTHER_BRAND_ID = "other";

/** DummyJSON category slug → one of our category ids. Unmapped categories are skipped. */
export const CATEGORY_MAP: Record<string, string> = {
  beauty: "beauty",
  "skin-care": "beauty",
  fragrances: "beauty",
  groceries: "grocery",
  "home-decoration": "home-decor",
  furniture: "home-living",
  "kitchen-accessories": "kitchen",
  laptops: "computer-accessories",
  smartphones: "electronics",
  tablets: "electronics",
  "mobile-accessories": "mobile-accessories",
  "sports-accessories": "sports",
  "mens-shirts": "men-clothing",
  "womens-dresses": "women-clothing",
  tops: "women-clothing",
  "mens-shoes": "footwear",
  "womens-shoes": "footwear",
  "womens-bags": "fashion",
  sunglasses: "fashion",
  "mens-watches": "fashion",
  "womens-watches": "fashion",
  "womens-jewellery": "gifts",
};

export interface DummyReview {
  rating: number;
  comment: string;
  date: string;
  reviewerName: string;
}

export interface DummyProduct {
  id: number;
  title: string;
  description: string;
  price: number;
  discountPercentage?: number;
  rating: number;
  stock: number;
  brand?: string;
  category: string;
  thumbnail: string;
  images: string[];
  tags?: string[];
  warrantyInformation?: string;
  dimensions?: { width: number; height: number; depth: number };
  reviews?: DummyReview[];
}

export interface RemoteCatalog {
  products: Product[];
  reviews: Review[];
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "item";
}

/** Round to the nearest 10 Taka so prices read naturally. */
const toBdt = (usd: number) => Math.round((usd * USD_TO_BDT) / 10) * 10;

/** Map one vendor product. Returns null when its category has no place in our catalogue. */
export function mapDummyProduct(raw: DummyProduct): Product | null {
  const categoryId = CATEGORY_MAP[raw.category];
  if (!categoryId) return null;
  // A product without a positive, finite price would be sellable for free (or show NaN): treat it as a bad record.
  if (typeof raw.price !== "number" || !Number.isFinite(raw.price) || raw.price <= 0) return null;

  const brandName = raw.brand?.trim() || "অন্যান্য";
  const slug = `${slugify(raw.title)}-${raw.id}`;
  const discount = raw.discountPercentage ?? 0;

  const attributes: ProductAttribute[] = [];
  if (raw.dimensions) {
    const { width, height, depth } = raw.dimensions;
    attributes.push({ key: "dimensions", label: "মাত্রা", value: `${width} × ${height} × ${depth}`, unit: "সেমি" });
  }
  if (raw.warrantyInformation) {
    attributes.push({ key: "warranty", label: "ওয়ারেন্টি", value: raw.warrantyInformation });
  }

  return {
    id: slug,
    slug,
    name: PRODUCT_NAMES_BN[raw.id] ?? raw.title,
    description: PRODUCT_DESCRIPTIONS_BN[raw.id] ?? raw.description,
    categoryId,
    // Unbranded products share one "other" brand, which is never featured.
    brandId: raw.brand?.trim() ? slugify(brandName) : OTHER_BRAND_ID,
    brandName,
    images: raw.images.length > 0 ? raw.images : [raw.thumbnail],
    price: toBdt(raw.price),
    compareAtPrice: discount > 0 ? toBdt(raw.price / (1 - discount / 100)) : undefined,
    stock: raw.stock,
    rating: Math.round(raw.rating * 10) / 10,
    reviewsCount: raw.reviews?.length ?? 0,
    attributes,
    variantOptions: [],
    variants: [],
    tags: raw.tags ?? [],
    isFeatured: raw.rating >= 4.5,
    isActive: true,
    createdAt: "2025-06-01",
    deliveryDays: 3,
  };
}

export function mapDummyReviews(raw: DummyProduct, productId: string): Review[] {
  return (raw.reviews ?? []).map((review, index) => ({
    id: `${productId}-r${index + 1}`,
    productId,
    authorName: review.reviewerName,
    rating: Math.round(review.rating),
    title: "গ্রাহকের মতামত",
    comment: review.comment,
    createdAt: review.date.slice(0, 10),
    verifiedPurchase: false,
  }));
}

/**
 * Fetch and map the whole catalogue. Cached for an hour by Next.js.
 * Throws on failure so the caller can fall back; failures are not cached.
 */
export async function fetchRemoteCatalog(): Promise<RemoteCatalog> {
  "use cache";
  cacheLife("hours");

  const response = await fetch(`${BASE_URL}/products?limit=200`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`DummyJSON responded ${response.status}`);

  const data = (await response.json()) as { products: DummyProduct[] };
  const products: Product[] = [];
  const reviews: Review[] = [];
  let skipped = 0;
  for (const raw of data.products) {
    // One malformed record must not discard the whole feed.
    try {
      const product = mapDummyProduct(raw);
      if (!product) continue;
      products.push(product);
      reviews.push(...mapDummyReviews(raw, product.id));
    } catch {
      skipped += 1;
    }
  }
  if (skipped > 0) console.warn(`[catalog] Skipped ${skipped} malformed product record(s) from the feed.`);
  return { products, reviews };
}
