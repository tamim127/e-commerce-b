/** Response shapes of A04's admin catalogue/inventory API (backend/src/modules/catalog, inventory). */

export interface VariantOptionDef {
  key: string;
  label: string;
  values: string[];
  swatches?: Record<string, string>;
}

export interface AdminVariant {
  id: string;
  sku: string;
  options: Record<string, string>;
  label: string | null;
  price: number | null;
  compareAtPrice: number | null;
  stock: number;
  image: string | null;
  position: number;
  isActive: boolean;
}

export interface AdminProductImage {
  id?: string;
  url: string;
  alt: string | null;
  mediaAssetId: string | null;
  position?: number;
}

export interface AdminProductAttribute {
  key: string;
  label: string;
  value: string;
  valueType: "STRING" | "NUMBER" | "BOOLEAN";
  unit: string | null;
}

export interface AdminProduct {
  id: string;
  slug: string;
  name: string;
  nameEn: string | null;
  description: string;
  status: "DRAFT" | "ACTIVE" | "ARCHIVED";
  isFeatured: boolean;
  categoryId: string;
  category: { id: string; slug: string; name: string; isActive: boolean } | null;
  brandId: string | null;
  brand: { id: string; slug: string; name: string } | null;
  sku: string | null;
  price: number | null;
  compareAtPrice: number | null;
  stock: number;
  productStock: number;
  lowStockThreshold: number;
  isLowStock: boolean;
  tags: string[];
  deliveryDays: number;
  weightGrams: number | null;
  seoTitle: string | null;
  seoDescription: string | null;
  soldCount: number;
  variantOptions: VariantOptionDef[];
  variants: AdminVariant[];
  images: AdminProductImage[];
  attributes: AdminProductAttribute[];
  publishedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCategory {
  id: string;
  slug: string;
  name: string;
  nameEn: string | null;
  description: string | null;
  image: string | null;
  icon: string | null;
  parentId: string | null;
  filterableAttributes: string[];
  order: number;
  productCount: number;
  seoTitle: string | null;
  seoDescription: string | null;
  isActive: boolean;
}

export interface AdminBrand {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logo: string | null;
  isFeatured: boolean;
  productCount: number;
  isActive: boolean;
}

export interface InventoryRow {
  productId: string;
  variantId: string | null;
  name: string;
  slug: string;
  sku: string | null;
  label: string | null;
  status: string;
  stock: number;
  lowStockThreshold: number;
  isLow: boolean;
}

export interface InventoryMovement {
  id: string;
  productId: string;
  variantId: string | null;
  reason: string;
  delta: number;
  resultingStock: number;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  createdAt: string;
  product: { name: string; slug: string } | null;
  variant: { sku: string; label: string | null } | null;
  actor: { id: string; fullName: string } | null;
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** Same rule as A04's IMAGE_URL_PATTERN: uploaded /media/... path or https URL. */
export const IMAGE_URL_RE = /^(\/media\/[A-Za-z0-9._/-]{1,300}|https:\/\/[^\s"'<>]{1,1000})$/;

/** Latin slug suggestion from an English name ("Cotton Saree 2" -> "cotton-saree-2"). */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

/** Categories ordered as a tree with depth, for indented <select> options. */
export function categoryOptions(
  categories: AdminCategory[],
  excludeId?: string,
  inactiveText = " (নিষ্ক্রিয়)",
): { value: string; label: string; depth: number }[] {
  const byParent = new Map<string | null, AdminCategory[]>();
  for (const c of categories) {
    const key = c.parentId && categories.some((p) => p.id === c.parentId) ? c.parentId : null;
    byParent.set(key, [...(byParent.get(key) ?? []), c]);
  }
  const out: { value: string; label: string; depth: number }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const c of (byParent.get(parent) ?? []).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name))) {
      if (c.id === excludeId) continue;
      out.push({ value: c.id, label: `${"— ".repeat(depth)}${c.name}${c.isActive ? "" : inactiveText}`, depth });
      walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
