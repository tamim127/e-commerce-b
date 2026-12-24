/*
 * Reference data required in EVERY environment (dev, test, staging, production).
 * Idempotent: safe to run repeatedly. Never overwrites values an admin has edited
 * (shipping, tax, settings are create-only; roles only GAIN missing permissions).
 *
 *   DATABASE_URL=... npx tsx prisma/seed.ts
 *
 * Business facts are NOT invented: settings are seeded empty; shipping and tax rows reproduce the
 * current storefront assumptions and are marked UNCONFIRMED until the owner confirms them.
 */
import { Prisma, type PrismaClient } from "../src/generated/prisma/client";
import { assertSeedableAccount, isDemoAccountEmail } from "../src/common/demo-accounts";
import { createSeedClient, describeTarget } from "./seed-client";

// Re-exported so every seed script can use the same guard (demo/example.test accounts are refused when NODE_ENV=production).
export { assertSeedableAccount, isDemoAccountEmail };

/** Permission catalogue from engineering/API_CONTRACTS.md. */
export const PERMISSIONS: Record<string, string> = {
  "*": "All permissions (administrator)",
  "dashboard:read": "View the admin dashboard",
  "products:read": "View products in admin",
  "products:write": "Create and edit products",
  "products:publish": "Publish and unpublish products",
  "categories:write": "Manage categories and brands",
  "media:write": "Upload media",
  "inventory:read": "View inventory and stock movements",
  "inventory:write": "Adjust inventory",
  "orders:read": "View orders",
  "orders:write": "Update order status and cancel orders",
  "orders:refund": "Create refunds",
  "payments:read": "View payments",
  "customers:read": "View customers",
  "customers:write": "Change customer status",
  "coupons:write": "Manage coupons",
  "campaigns:write": "Manage campaigns and flash sales",
  "reviews:moderate": "Moderate reviews",
  "content:write": "Manage CMS content and pages",
  "settings:write": "Change business settings",
  "communication:read": "View contact submissions and newsletter subscribers",
  "communication:write": "Handle contact submissions and newsletter",
  "roles:manage": "Manage roles and staff permissions",
  "audit:read": "View audit logs",
};

const ALL_KEYS = Object.keys(PERMISSIONS).filter((k) => k !== "*");
const withPrefix = (prefix: string) => ALL_KEYS.filter((k) => k.startsWith(prefix));

/** Seeded system roles (API_CONTRACTS.md). */
export const ROLES: Record<string, { description: string; permissions: string[] }> = {
  customer: { description: "Storefront customer", permissions: [] },
  support: {
    description: "Customer support",
    permissions: ["dashboard:read", "orders:read", "customers:read", ...withPrefix("communication:"), "reviews:moderate"],
  },
  catalog_manager: {
    description: "Catalogue manager",
    permissions: [
      ...withPrefix("products:"),
      "categories:write",
      "media:write",
      ...withPrefix("inventory:"),
      "coupons:write",
      "campaigns:write",
      "content:write",
    ],
  },
  order_manager: {
    description: "Order manager",
    permissions: [...withPrefix("orders:"), "payments:read", "customers:read", "inventory:read"],
  },
  admin: { description: "Administrator (all permissions)", permissions: ["*", ...ALL_KEYS] },
};

const UNCONFIRMED =
  "UNCONFIRMED: reproduces the storefront's current assumption (src/lib/checkout.ts, src/lib/cart.ts, src/config/site.ts); the owner must confirm before launch.";

const SHIPPING_METHODS = [
  {
    code: "standard",
    name: "স্ট্যান্ডার্ড ডেলিভারি",
    nameEn: "Standard delivery",
    description: "২–৫ কার্যদিবস",
    baseRate: "60",
    freeShippingThreshold: "1500",
    minDeliveryDays: 2,
    maxDeliveryDays: 5,
    requiresAddress: true,
    position: 1,
  },
  {
    code: "express",
    name: "এক্সপ্রেস ডেলিভারি",
    nameEn: "Express delivery",
    description: "ঢাকায় ২৪ ঘণ্টা, অন্যত্র ১–২ দিন",
    baseRate: "150",
    freeShippingThreshold: null,
    minDeliveryDays: 1,
    maxDeliveryDays: 2,
    requiresAddress: true,
    position: 2,
  },
  {
    code: "pickup",
    name: "স্টোর পিকআপ",
    nameEn: "Store pickup",
    description: "স্টোর থেকে সংগ্রহ",
    baseRate: "0",
    freeShippingThreshold: null,
    minDeliveryDays: null,
    maxDeliveryDays: null,
    requiresAddress: false,
    position: 3,
  },
] as const;

/**
 * Business settings skeleton. Keys match A06's whitelist (backend/src/modules/settings/settings.registry.ts).
 * Business facts are EMPTY; only `lowStockThreshold` carries A06's operational default.
 */
const SETTINGS: Array<{ key: string; value: Prisma.InputJsonValue; isPublic: boolean; description: string }> = [
  { key: "storeName", value: "", isPublic: true, description: "Store name (Bengali)" },
  { key: "storeNameEn", value: "", isPublic: true, description: "Store name (English)" },
  { key: "tagline", value: "", isPublic: true, description: "Tagline" },
  { key: "contactEmail", value: "", isPublic: true, description: "Public support email" },
  { key: "contactPhone", value: "", isPublic: true, description: "Public support phone" },
  { key: "supportHours", value: "", isPublic: true, description: "Support hours" },
  { key: "address", value: "", isPublic: true, description: "Business address" },
  { key: "socialFacebook", value: "", isPublic: true, description: "Facebook URL" },
  { key: "socialInstagram", value: "", isPublic: true, description: "Instagram URL" },
  { key: "socialYoutube", value: "", isPublic: true, description: "YouTube URL" },
  { key: "socialTiktok", value: "", isPublic: true, description: "TikTok URL" },
  { key: "socialLinkedin", value: "", isPublic: true, description: "LinkedIn URL" },
  { key: "seoDefaultTitle", value: "", isPublic: true, description: "Default SEO title" },
  { key: "seoDefaultDescription", value: "", isPublic: true, description: "Default SEO description" },
  { key: "seoOgImageUrl", value: "", isPublic: true, description: "Default Open Graph image URL" },
  { key: "lowStockThreshold", value: 5, isPublic: false, description: "Low-stock alert threshold (units)" },
  { key: "orderNotificationEmail", value: "", isPublic: false, description: "Staff email for new-order notifications" },
];

export async function seedReference(prisma: PrismaClient): Promise<void> {
  // Permissions
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { key }, create: { key, description }, update: { description } });
  }
  const permissionIds = new Map((await prisma.permission.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]));

  // Roles (add-only permission sync: never removes a grant an admin made)
  for (const [name, role] of Object.entries(ROLES)) {
    const saved = await prisma.role.upsert({
      where: { name },
      create: { name, description: role.description, isSystem: true },
      update: { isSystem: true },
    });
    const data = role.permissions.map((key) => {
      const permissionId = permissionIds.get(key);
      if (!permissionId) throw new Error(`unknown permission ${key}`);
      return { roleId: saved.id, permissionId };
    });
    if (data.length) await prisma.rolePermission.createMany({ data, skipDuplicates: true });
  }

  // Shipping methods (create-only)
  for (const m of SHIPPING_METHODS) {
    await prisma.shippingMethod.upsert({
      where: { code: m.code },
      update: {},
      create: {
        ...m,
        baseRate: new Prisma.Decimal(m.baseRate),
        freeShippingThreshold: m.freeShippingThreshold === null ? null : new Prisma.Decimal(m.freeShippingThreshold),
        notes: UNCONFIRMED,
      },
    });
  }

  // Tax: the storefront applies no tax. One inactive VAT row so the admin can configure it.
  await prisma.taxRate.upsert({
    where: { code: "VAT" },
    update: {},
    create: {
      code: "VAT",
      name: "মূসক (VAT)",
      ratePercent: new Prisma.Decimal(0),
      inclusive: true,
      isActive: false,
      notes:
        "UNCONFIRMED: the storefront currently charges no tax and treats prices as final. Rate, inclusivity and applicability must be confirmed by the owner/accountant.",
    },
  });

  // Business settings skeleton (create-only, empty facts)
  for (const s of SETTINGS) {
    await prisma.businessSetting.upsert({
      where: { key: s.key },
      update: {},
      create: { key: s.key, value: s.value, isPublic: s.isPublic, description: s.description },
    });
  }

  // Welcome offer (Features v2 #2): 10% off a first order, create-only so an admin's edits are never overwritten.
  const welcome = await prisma.coupon.findUnique({ where: { code: "WELCOME10" }, select: { id: true } });
  if (!welcome) {
    await prisma.coupon.create({
      data: {
        code: "WELCOME10",
        type: "PERCENT",
        value: new Prisma.Decimal(10),
        minSubtotal: new Prisma.Decimal(500),
        maxDiscount: new Prisma.Decimal(200),
        description: "প্রথম অর্ডারে ১০% ছাড়",
        expiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
        isActive: true,
        firstOrderOnly: true,
        isPublic: true,
      },
    });
  }
}

/**
 * NODE_ENV=production: demo/example staff accounts must not exist or be created. This script creates no accounts itself;
 * it (1) refuses if an operator asks it to seed one through SEED_ADMIN_EMAIL, and (2) reports demo staff that are
 * already present, so they get suspended before real customers arrive. Existing rows are never changed here.
 */
export async function guardDemoAccounts(prisma: PrismaClient, nodeEnv: string | undefined = process.env.NODE_ENV): Promise<number> {
  if (nodeEnv !== "production") return 0;
  if (process.env.SEED_ADMIN_EMAIL) assertSeedableAccount(process.env.SEED_ADMIN_EMAIL, nodeEnv);
  const staff = await prisma.user.findMany({
    where: { deletedAt: null, status: "ACTIVE", roles: { some: { role: { name: { not: "customer" } } } } },
    select: { email: true },
    take: 500,
  });
  const demo = staff.filter((u) => isDemoAccountEmail(u.email));
  if (demo.length > 0) {
    console.error(
      `seed: WARNING ${demo.length} active demo/example staff account(s) exist in a PRODUCTION database. Suspend or delete them before real use (audit M7).`,
    );
  }
  return demo.length;
}

async function main(): Promise<void> {
  const prisma = createSeedClient();
  try {
    console.log(`seed: reference data -> ${describeTarget()}`);
    await guardDemoAccounts(prisma);
    await seedReference(prisma);
    const [permissions, roles, shipping, settings] = await Promise.all([
      prisma.permission.count(),
      prisma.role.count(),
      prisma.shippingMethod.count(),
      prisma.businessSetting.count(),
    ]);
    console.log(`seed: ok (permissions=${permissions}, roles=${roles}, shippingMethods=${shipping}, settings=${settings})`);
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
