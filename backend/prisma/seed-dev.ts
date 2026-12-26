/*
 * DEVELOPMENT / DEMO data. Refuses to run when NODE_ENV=production, and refuses unless SEED_DEMO_CATALOGUE=1.
 *
 *   DATABASE_URL=... SEED_DEMO_CATALOGUE=1 SEED_STAFF_PASSWORD=... SEED_DEV_PASSWORD=... npx tsx prisma/seed-dev.ts
 *
 * - Runs the reference seed first (roles, permissions, shipping, tax, settings).
 * - Imports the storefront demo catalogue from ../../src/data (categories, brands, products,
 *   variants, images, attributes, reviews, demo coupons). Slugs are preserved so storefront
 *   URLs keep working; ids become UUIDs.
 * - Creates synthetic staff/customer accounts on the reserved `example.test` domain.
 * Idempotent: upserts by slug / sku / email; existing rows are updated to the demo values,
 * reviews and initial inventory movements are only created once.
 */
import { resolve } from "node:path";
import { hash } from "@node-rs/argon2";
import {
  InventoryReason,
  AttributeValueType,
  CouponType,
  Prisma,
  ProductStatus,
  ReviewStatus,
  type PrismaClient,
} from "../src/generated/prisma/client";
import { createSeedClient, describeTarget } from "./seed-client";
import { seedReference } from "./seed";
import { DEMO_CATEGORY_PHOTOS, DEMO_PHOTOS } from "./demo-photos";

// ── Minimal shapes of the storefront demo data (src/types). Declared locally so the backend
// type-check does not need the frontend's "@/..." path aliases.
type AttributeValue = string | number | boolean;
interface DemoCategory {
  id: string;
  slug: string;
  name: string;
  nameEn: string;
  description: string;
  image: string;
  icon: string;
  parentId: string | null;
  filterableAttributes: string[];
  order: number;
}
interface DemoBrand {
  id: string;
  slug: string;
  name: string;
  logo: string;
  isFeatured: boolean;
}
interface DemoOptionDefinition {
  key: string;
  label: string;
  values: string[];
  swatches?: Record<string, string>;
}
interface DemoVariant {
  id: string;
  sku: string;
  options: Record<string, string>;
  price: number;
  compareAtPrice?: number;
  stock: number;
  image?: string;
}
interface DemoProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  brandId: string;
  images: string[];
  price: number;
  compareAtPrice?: number;
  stock: number;
  rating: number;
  reviewsCount: number;
  attributes: Array<{ key: string; label: string; value: AttributeValue; unit?: string }>;
  variantOptions: DemoOptionDefinition[];
  variants: DemoVariant[];
  tags: string[];
  isFeatured: boolean;
  isActive: boolean;
  createdAt: string;
  deliveryDays: number;
}
interface DemoReview {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  createdAt: string;
  verifiedPurchase: boolean;
}
interface DemoCoupon {
  code: string;
  type: "percent" | "fixed" | "delivery";
  value: number;
  minSubtotal: number;
  maxDiscount?: number;
  description: string;
  expiresAt: string;
  isActive: boolean;
}

const DATA_DIR = resolve(__dirname, "..", "..", "src", "data");

/** Load a demo data module with tsx's require hook (the files only use type-only "@/..." imports). */
function loadDemo<T>(file: string): T {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require(resolve(DATA_DIR, file)) as T;
}

/** One synthetic account per seeded role (A09 request, approved by TL). Staff use SEED_STAFF_PASSWORD, the customer SEED_DEV_PASSWORD. */
const DEMO_ACCOUNTS = [
  { email: "admin@example.test", fullName: "Demo Admin", phone: "01700000001", roles: ["admin"], staff: true },
  {
    email: "catalog-manager@example.test",
    fullName: "Demo Catalog Manager",
    phone: "01700000002",
    roles: ["catalog_manager"],
    staff: true,
  },
  { email: "order-manager@example.test", fullName: "Demo Order Manager", phone: "01700000005", roles: ["order_manager"], staff: true },
  { email: "support@example.test", fullName: "Demo Support", phone: "01700000003", roles: ["support"], staff: true },
  { email: "customer@example.test", fullName: "Demo Customer", phone: "01700000004", roles: ["customer"], staff: false },
] as const;

const ARGON_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 } as const;

const dec = (n: number | undefined | null) => (n === undefined || n === null ? null : new Prisma.Decimal(n));

/** "YYYY-MM-DD" in Bangladesh time -> Date. */
const bdDate = (day: string, time = "10:00:00") => new Date(`${day}T${time}+06:00`);

function valueType(v: AttributeValue): AttributeValueType {
  if (typeof v === "number") return AttributeValueType.NUMBER;
  if (typeof v === "boolean") return AttributeValueType.BOOLEAN;
  return AttributeValueType.STRING;
}

function variantLabel(options: Record<string, string>, defs: DemoOptionDefinition[]): string {
  return defs
    .filter((d) => options[d.key] !== undefined)
    .map((d) => `${d.label}: ${options[d.key]}`)
    .join(" · ");
}

export function assertNotProduction(): void {
  if (process.env.NODE_ENV === "production") {
    throw new Error("seed-dev refuses to run with NODE_ENV=production (demo catalogue and synthetic accounts)");
  }
}

/**
 * Second lock (ARCHITECTURE_REVIEW_V2 risk 1): the demo catalogue and the *@example.test accounts are only ever loaded
 * on purpose. Without SEED_DEMO_CATALOGUE=1 the script refuses, so a wrong NODE_ENV, a copied command or a CI step
 * pointed at the wrong DATABASE_URL cannot fill a real shop with demo data. Production is refused regardless.
 */
export function assertDemoSeedAllowed(): void {
  assertNotProduction();
  if (process.env.SEED_DEMO_CATALOGUE !== "1") {
    throw new Error(
      "seed-dev refuses to run: set SEED_DEMO_CATALOGUE=1 to confirm you want the DEMO catalogue and synthetic *@example.test accounts in " +
        "THIS database (never a real shop database). The live stack does not use this script.",
    );
  }
}

async function seedCatalogue(prisma: PrismaClient): Promise<{ products: number; variants: number; reviews: number }> {
  const { CATEGORIES } = loadDemo<{ CATEGORIES: DemoCategory[] }>("categories.ts");
  const { BRANDS } = loadDemo<{ BRANDS: DemoBrand[] }>("brands.ts");
  const { PRODUCTS } = loadDemo<{ PRODUCTS: DemoProduct[] }>("products.ts");
  const { REVIEWS } = loadDemo<{ REVIEWS: DemoReview[] }>("reviews.ts");

  // Categories: parents first.
  const categoryIds = new Map<string, string>();
  const ordered = [...CATEGORIES].sort((a, b) => Number(a.parentId !== null) - Number(b.parentId !== null));
  for (const c of ordered) {
    const parentId = c.parentId ? categoryIds.get(c.parentId) : null;
    if (c.parentId && !parentId) throw new Error(`category ${c.slug}: parent ${c.parentId} not found`);
    const data = {
      name: c.name,
      nameEn: c.nameEn,
      description: c.description,
      imageUrl: DEMO_CATEGORY_PHOTOS[c.slug] ?? c.image, // demo photo (Pexels) where available
      icon: c.icon,
      filterableAttributes: c.filterableAttributes,
      position: c.order,
      parentId: parentId ?? null,
      isActive: true,
    };
    const saved = await prisma.category.upsert({ where: { slug: c.slug }, create: { slug: c.slug, ...data }, update: data });
    categoryIds.set(c.id, saved.id);
  }

  const brandIds = new Map<string, string>();
  for (const b of BRANDS) {
    const data = { name: b.name, logoUrl: b.logo, isFeatured: b.isFeatured, isActive: true };
    const saved = await prisma.brand.upsert({ where: { slug: b.slug }, create: { slug: b.slug, ...data }, update: data });
    brandIds.set(b.id, saved.id);
  }

  let variantCount = 0;
  const productIds = new Map<string, string>();
  for (const p of PRODUCTS) {
    const categoryId = categoryIds.get(p.categoryId);
    if (!categoryId) throw new Error(`product ${p.slug}: category ${p.categoryId} not found`);
    const hasVariants = p.variants.length > 0;
    const createdAt = bdDate(p.createdAt);
    const data = {
      name: p.name,
      description: p.description,
      categoryId,
      brandId: brandIds.get(p.brandId) ?? null,
      sku: hasVariants ? null : p.slug.toUpperCase(),
      price: new Prisma.Decimal(p.price),
      compareAtPrice: dec(p.compareAtPrice),
      // With variants the stock lives on the variants.
      stock: hasVariants ? 0 : p.stock,
      status: p.isActive ? ProductStatus.ACTIVE : ProductStatus.DRAFT,
      isFeatured: p.isFeatured,
      tags: p.tags,
      deliveryDays: p.deliveryDays,
      variantOptions: p.variantOptions as unknown as Prisma.InputJsonValue,
      // Demo figures imported as-is so the demo storefront looks the same (dev data only).
      ratingAvg: new Prisma.Decimal(p.rating),
      reviewsCount: p.reviewsCount,
      publishedAt: p.isActive ? createdAt : null,
      deletedAt: null,
    };
    const existing = await prisma.product.findUnique({ where: { slug: p.slug }, select: { id: true } });
    const saved = await prisma.product.upsert({
      where: { slug: p.slug },
      create: { slug: p.slug, createdAt, ...data },
      update: data,
    });
    productIds.set(p.id, saved.id);

    // Images and attributes: replace with the demo set.
    await prisma.productImage.deleteMany({ where: { productId: saved.id } });
    // Demo photos (DummyJSON / Pexels CDN, see demo-photos.ts); otherwise the bundled placeholder artwork.
    const images = DEMO_PHOTOS[p.slug] ?? p.images;
    await prisma.productImage.createMany({
      data: images.map((url, position) => ({ productId: saved.id, url, alt: p.name, position })),
    });
    await prisma.productAttribute.deleteMany({ where: { productId: saved.id } });
    if (p.attributes.length) {
      await prisma.productAttribute.createMany({
        data: p.attributes.map((a, position) => ({
          productId: saved.id,
          key: a.key,
          label: a.label,
          value: String(a.value),
          valueType: valueType(a.value),
          unit: a.unit ?? null,
          position,
        })),
      });
    }

    // Variants (upsert by SKU) + initial stock movement once.
    for (const [position, v] of p.variants.entries()) {
      const vData = {
        productId: saved.id,
        options: v.options,
        label: variantLabel(v.options, p.variantOptions),
        price: new Prisma.Decimal(v.price),
        compareAtPrice: dec(v.compareAtPrice ?? p.compareAtPrice),
        stock: v.stock,
        imageUrl: v.image ?? null,
        position,
        isActive: true,
      };
      const variant = await prisma.productVariant.upsert({ where: { sku: v.sku }, create: { sku: v.sku, ...vData }, update: vData });
      variantCount++;
      const hasInitial = await prisma.inventoryMovement.count({ where: { variantId: variant.id, reason: InventoryReason.INITIAL } });
      if (!hasInitial && v.stock > 0) {
        await prisma.inventoryMovement.create({
          data: {
            productId: saved.id,
            variantId: variant.id,
            reason: InventoryReason.INITIAL,
            delta: v.stock,
            resultingStock: v.stock,
            referenceType: "seed",
            referenceId: "seed-dev",
            note: "Demo catalogue import",
          },
        });
      }
    }
    if (!hasVariants && !existing && p.stock > 0) {
      await prisma.inventoryMovement.create({
        data: {
          productId: saved.id,
          reason: InventoryReason.INITIAL,
          delta: p.stock,
          resultingStock: p.stock,
          referenceType: "seed",
          referenceId: "seed-dev",
          note: "Demo catalogue import",
        },
      });
    }
  }

  // Reviews: imported once per product (anonymous, approved).
  let reviewCount = 0;
  const byProduct = new Map<string, DemoReview[]>();
  for (const r of REVIEWS) byProduct.set(r.productId, [...(byProduct.get(r.productId) ?? []), r]);
  for (const [demoProductId, reviews] of byProduct) {
    const productId = productIds.get(demoProductId);
    if (!productId) continue;
    const existing = await prisma.review.count({ where: { productId, userId: null } });
    if (existing) continue;
    await prisma.review.createMany({
      data: reviews.map((r) => ({
        productId,
        authorName: r.authorName,
        rating: r.rating,
        title: r.title,
        comment: r.comment,
        status: ReviewStatus.APPROVED,
        verifiedPurchase: r.verifiedPurchase,
        createdAt: bdDate(r.createdAt, "12:00:00"),
      })),
    });
    reviewCount += reviews.length;
  }

  return { products: PRODUCTS.length, variants: variantCount, reviews: reviewCount };
}

async function seedDemoCoupons(prisma: PrismaClient): Promise<number> {
  const { COUPONS } = loadDemo<{ COUPONS: DemoCoupon[] }>("coupons.ts");
  const typeMap = { percent: CouponType.PERCENT, fixed: CouponType.FIXED, delivery: CouponType.FREE_SHIPPING } as const;
  for (const c of COUPONS) {
    const data = {
      type: typeMap[c.type],
      value: new Prisma.Decimal(c.type === "delivery" ? 0 : c.value),
      minSubtotal: new Prisma.Decimal(c.minSubtotal),
      maxDiscount: dec(c.maxDiscount),
      description: c.description,
      // Storefront rule: valid until the end of the day in Bangladesh time.
      expiresAt: bdDate(c.expiresAt, "23:59:59"),
      isActive: c.isActive,
    };
    await prisma.coupon.upsert({ where: { code: c.code.toUpperCase() }, create: { code: c.code.toUpperCase(), ...data }, update: data });
  }
  return COUPONS.length;
}

async function seedAccounts(prisma: PrismaClient, passwords: { staff: string; customer: string }): Promise<number> {
  const staffHash = await hash(passwords.staff, ARGON_OPTIONS);
  const customerHash = await hash(passwords.customer, ARGON_OPTIONS);
  const roles = new Map((await prisma.role.findMany({ select: { id: true, name: true } })).map((r) => [r.name, r.id]));
  const now = new Date();
  for (const a of DEMO_ACCOUNTS) {
    const passwordHash = a.staff ? staffHash : customerHash;
    const user = await prisma.user.upsert({
      where: { email: a.email },
      create: { email: a.email, fullName: a.fullName, phone: a.phone, passwordHash, emailVerifiedAt: now },
      update: { fullName: a.fullName, phone: a.phone, passwordHash, status: "ACTIVE", deletedAt: null },
    });
    for (const roleName of a.roles) {
      const roleId = roles.get(roleName);
      if (!roleId) throw new Error(`role ${roleName} missing (reference seed not applied?)`);
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId } },
        create: { userId: user.id, roleId },
        update: {},
      });
    }
  }
  return DEMO_ACCOUNTS.length;
}

async function main(): Promise<void> {
  assertDemoSeedAllowed();
  const valid = (p: string | undefined): p is string => !!p && p.length >= 8 && /\d/.test(p) && /\D/.test(p);
  const customer = process.env.SEED_DEV_PASSWORD;
  const staff = process.env.SEED_STAFF_PASSWORD;
  if (!valid(customer) || !valid(staff)) {
    throw new Error(
      "Set SEED_STAFF_PASSWORD (staff accounts) and SEED_DEV_PASSWORD (customer account): 8+ chars, at least one digit and one non-digit. " +
        "See engineering/DATABASE_DOCUMENTATION.md (Seeding).",
    );
  }
  const prisma = createSeedClient();
  try {
    console.log(`seed-dev: -> ${describeTarget()}`);
    await seedReference(prisma);
    const catalogue = await seedCatalogue(prisma);
    const coupons = await seedDemoCoupons(prisma);
    const accounts = await seedAccounts(prisma, { staff, customer });
    console.log(
      `seed-dev: ok (products=${catalogue.products}, variants=${catalogue.variants}, newReviews=${catalogue.reviews}, coupons=${coupons}, accounts=${accounts})`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
