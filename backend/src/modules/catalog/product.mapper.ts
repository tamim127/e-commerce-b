import type { Prisma } from "../../generated/prisma/client";
import type { EffectivePrice, SaleRule } from "../promotions/domain/pricing";
import { effectiveUnitPrice } from "../promotions/domain/pricing";
import { paisaToTaka, toPaisa, toPaisaOrNull } from "./domain/money";

/** Relations loaded for every public product response. */
export const publicProductInclude = {
  brand: { select: { id: true, slug: true, name: true } },
  category: { select: { id: true, slug: true, name: true, parentId: true } },
  images: { orderBy: { position: "asc" } },
  attributes: { orderBy: { position: "asc" } },
  variants: { where: { isActive: true }, orderBy: { position: "asc" } },
} satisfies Prisma.ProductInclude;

export type PublicProductRow = Prisma.ProductGetPayload<{ include: typeof publicProductInclude }>;

export interface VariantOptionDefinitionDto {
  key: string;
  label: string;
  values: string[];
  swatches?: Record<string, string>;
}

export interface ProductVariantDto {
  id: string;
  sku: string;
  options: Record<string, string>;
  label: string | null;
  /** Effective price (Taka) incl. an active flash sale. */
  price: number;
  /** Strike-through price, omitted when there is none. */
  compareAtPrice?: number;
  listPrice: number;
  stock: number;
  image?: string;
}

export interface ProductAttributeDto {
  key: string;
  label: string;
  value: string | number | boolean;
  unit?: string;
}

/** Mirrors the storefront `Product` type (src/types/index.ts) plus a few API extras. */
export interface ProductDto {
  id: string;
  slug: string;
  name: string;
  nameEn: string | null;
  description: string;
  categoryId: string;
  category: { id: string; slug: string; name: string };
  brandId: string;
  brandSlug: string | null;
  brandName: string;
  images: string[];
  imageAlts: (string | null)[];
  price: number;
  compareAtPrice?: number;
  listPrice: number;
  stock: number;
  inStock: boolean;
  rating: number;
  reviewsCount: number;
  soldCount: number;
  attributes: ProductAttributeDto[];
  variantOptions: VariantOptionDefinitionDto[];
  variants: ProductVariantDto[];
  tags: string[];
  isFeatured: boolean;
  isActive: boolean;
  createdAt: string;
  publishedAt: string | null;
  deliveryDays: number;
  flashSale: { campaignId: string; endsAt: string } | null;
}

export function parseVariantOptions(value: Prisma.JsonValue): VariantOptionDefinitionDto[] {
  if (!Array.isArray(value)) return [];
  const out: VariantOptionDefinitionDto[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const o = item as Record<string, unknown>;
    if (typeof o.key !== "string") continue;
    const values = Array.isArray(o.values) ? o.values.filter((v): v is string => typeof v === "string") : [];
    const def: VariantOptionDefinitionDto = { key: o.key, label: typeof o.label === "string" ? o.label : o.key, values };
    if (o.swatches && typeof o.swatches === "object" && !Array.isArray(o.swatches)) {
      def.swatches = Object.fromEntries(
        Object.entries(o.swatches as Record<string, unknown>).filter(([, v]) => typeof v === "string"),
      ) as Record<string, string>;
    }
    out.push(def);
  }
  return out;
}

export function parseOptions(value: Prisma.JsonValue): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([, v]) => typeof v === "string")) as Record<
    string,
    string
  >;
}

function attributeValue(value: string, type: string): string | number | boolean {
  if (type === "NUMBER" && value.trim() !== "" && Number.isFinite(Number(value))) return Number(value);
  if (type === "BOOLEAN") return value === "true";
  return value;
}

function compareAt(price: EffectivePrice): number | undefined {
  return price.compareAtPrice !== null && price.compareAtPrice > price.unitPrice ? paisaToTaka(price.compareAtPrice) : undefined;
}

export function priceProduct(
  product: { id: string; price: Prisma.Decimal; compareAtPrice: Prisma.Decimal | null },
  variant: { id: string; price: Prisma.Decimal; compareAtPrice: Prisma.Decimal | null } | null,
  rules: readonly SaleRule[],
  at: Date,
): EffectivePrice {
  const source = variant ?? product;
  return effectiveUnitPrice(
    {
      productId: product.id,
      variantId: variant?.id ?? null,
      listPricePaisa: toPaisa(source.price),
      compareAtPricePaisa: toPaisaOrNull(source.compareAtPrice),
    },
    rules,
    at,
  );
}

export function toProductDto(p: PublicProductRow, rules: readonly SaleRule[], at: Date): ProductDto {
  const variants = p.variants.map((v) => ({ v, price: priceProduct(p, v, rules, at) }));
  // Product-level display price: the cheapest purchasable option ("from" price) when there are variants.
  let display: EffectivePrice;
  if (variants.length > 0) {
    const inStock = variants.filter((x) => x.v.stock > 0);
    const pool = inStock.length > 0 ? inStock : variants;
    display = pool.reduce((best, x) => (x.price.unitPrice < best.unitPrice ? x.price : best), pool[0].price);
  } else {
    display = priceProduct(p, null, rules, at);
  }
  const stock = variants.length > 0 ? variants.reduce((sum, x) => sum + x.v.stock, 0) : p.stock;
  const sale = [display, ...variants.map((x) => x.price)].find((x) => x.campaignId && x.saleEndsAt);

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    nameEn: p.nameEn,
    description: p.description,
    categoryId: p.categoryId,
    category: { id: p.category.id, slug: p.category.slug, name: p.category.name },
    brandId: p.brand?.id ?? "",
    brandSlug: p.brand?.slug ?? null,
    brandName: p.brand?.name ?? "",
    images: p.images.map((i) => i.url),
    imageAlts: p.images.map((i) => i.alt),
    price: paisaToTaka(display.unitPrice),
    compareAtPrice: compareAt(display),
    listPrice: paisaToTaka(display.listPrice),
    stock,
    inStock: stock > 0,
    rating: Number(p.ratingAvg.toString()),
    reviewsCount: p.reviewsCount,
    soldCount: p.soldCount,
    attributes: p.attributes.map((a) => ({
      key: a.key,
      label: a.label,
      value: attributeValue(a.value, a.valueType),
      ...(a.unit ? { unit: a.unit } : {}),
    })),
    variantOptions: parseVariantOptions(p.variantOptions),
    variants: variants.map(({ v, price }) => ({
      id: v.id,
      sku: v.sku,
      options: parseOptions(v.options),
      label: v.label,
      price: paisaToTaka(price.unitPrice),
      compareAtPrice: compareAt(price),
      listPrice: paisaToTaka(price.listPrice),
      stock: v.stock,
      ...(v.imageUrl ? { image: v.imageUrl } : {}),
    })),
    tags: p.tags,
    isFeatured: p.isFeatured,
    isActive: true,
    createdAt: p.createdAt.toISOString(),
    publishedAt: p.publishedAt?.toISOString() ?? null,
    deliveryDays: p.deliveryDays,
    flashSale: sale ? { campaignId: sale.campaignId!, endsAt: sale.saleEndsAt!.toISOString() } : null,
  };
}
