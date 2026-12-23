import type { Prisma } from "../../../generated/prisma/client";
import type { SortKey } from "./catalog-query";

/** What every public (storefront) product query is restricted to. */
export const PUBLIC_PRODUCT_WHERE = {
  status: "ACTIVE",
  deletedAt: null,
  category: { isActive: true },
} satisfies Prisma.ProductWhereInput;

export interface ProductFilters {
  /** Restrict to these ids (text search result). */
  ids?: string[];
  categoryIds?: string[];
  brandIds?: string[];
  /** Taka, as decimal strings for Prisma Decimal comparison. */
  minPrice?: string;
  maxPrice?: string;
  minRating?: number;
  inStock?: boolean;
  attrs?: Record<string, string[]>;
  excludeIds?: string[];
}

export const IN_STOCK_WHERE: Prisma.ProductWhereInput = {
  OR: [
    { variants: { some: { isActive: true, stock: { gt: 0 } } } },
    { AND: [{ variants: { none: { isActive: true } } }, { stock: { gt: 0 } }] },
  ],
};

export function buildProductWhere(f: ProductFilters): Prisma.ProductWhereInput {
  const and: Prisma.ProductWhereInput[] = [PUBLIC_PRODUCT_WHERE];
  if (f.ids) and.push({ id: { in: f.ids } });
  if (f.excludeIds?.length) and.push({ id: { notIn: f.excludeIds } });
  if (f.categoryIds) and.push({ categoryId: { in: f.categoryIds } });
  if (f.brandIds) and.push({ brandId: { in: f.brandIds } });
  if (f.minPrice !== undefined) and.push({ price: { gte: f.minPrice } });
  if (f.maxPrice !== undefined) and.push({ price: { lte: f.maxPrice } });
  if (f.minRating !== undefined) and.push({ ratingAvg: { gte: f.minRating } });
  if (f.inStock) and.push(IN_STOCK_WHERE);
  // Attribute/variant options: AND across keys, OR within a key (same as the storefront).
  for (const [key, values] of Object.entries(f.attrs ?? {})) {
    and.push({
      OR: [
        { attributes: { some: { key, value: { in: values } } } },
        { variants: { some: { isActive: true, OR: values.map((v) => ({ options: { path: [key], equals: v } })) } } },
      ],
    });
  }
  return { AND: and };
}

export function productOrderBy(sort: SortKey): Prisma.ProductOrderByWithRelationInput[] {
  switch (sort) {
    case "popular":
      return [{ soldCount: "desc" }, { reviewsCount: "desc" }, { id: "asc" }];
    case "newest":
      return [{ createdAt: "desc" }, { id: "asc" }];
    case "rating":
      return [{ ratingAvg: "desc" }, { reviewsCount: "desc" }, { id: "asc" }];
    case "price-asc":
      return [{ price: "asc" }, { id: "asc" }];
    case "price-desc":
      return [{ price: "desc" }, { id: "asc" }];
    default:
      return [{ isFeatured: "desc" }, { soldCount: "desc" }, { createdAt: "desc" }, { id: "asc" }];
  }
}
