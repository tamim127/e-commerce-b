import { PERMISSIONS, ROLES } from "../../prisma/seed";
import type { PrismaService } from "../../src/prisma/prisma.service";

/** Tables never truncated: Prisma's migration ledger. */
const ALWAYS_KEEP = ["_prisma_migrations"];

/** Reference tables every suite may rely on (FS-002): re-seeded after truncation unless `reseedRoles: false`. */
export const ROLE_TABLES = ["roles", "permissions", "role_permissions"] as const;

/**
 * Empties every table in the `public` schema (RESTART IDENTITY CASCADE). Refuses to run against a database
 * whose name does not look like a test/agent database, so it can never wipe kb_dev or production.
 * `except` keeps tables untouched, e.g. `truncateAll(prisma, { except: ["roles", "permissions", "role_permissions"] })`.
 *
 * FS-002: afterwards the system roles and permissions from `prisma/seed.ts` (ROLES, PERMISSIONS) are re-seeded
 * idempotently, so suites do not depend on run order (auth/users need the `customer` role). Pass
 * `reseedRoles: false` for a test that needs truly empty role tables. Other reference data (shipping, tax,
 * settings) is NOT re-seeded; suites that need it call `seedReference()` themselves.
 */
export async function truncateAll(prisma: PrismaService, opts: { except?: string[]; reseedRoles?: boolean } = {}): Promise<void> {
  const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
  if (!/^kb_(a\d{2}|test_[a-z0-9_]+|test)$/.test(db)) {
    throw new Error(`truncateAll refused: database "${db}" is not an agent/test database (kb_aNN, kb_test_*)`);
  }
  const keep = new Set([...ALWAYS_KEEP, ...(opts.except ?? [])]);
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  const tables = rows.map((r) => r.tablename).filter((t) => !keep.has(t));
  if (tables.length) {
    const list = tables.map((t) => `"public"."${t.replace(/"/g, '""')}"`).join(", ");
    await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
  }
  if (opts.reseedRoles !== false) await seedRoles(prisma);
}

/** Idempotent upsert of the system permissions/roles/grants (same data and add-only rule as prisma/seed.ts). */
export async function seedRoles(prisma: PrismaService): Promise<void> {
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { key }, create: { key, description }, update: {} });
  }
  const ids = new Map((await prisma.permission.findMany({ select: { id: true, key: true } })).map((p) => [p.key, p.id]));
  for (const [name, role] of Object.entries(ROLES)) {
    const saved = await prisma.role.upsert({
      where: { name },
      create: { name, description: role.description, isSystem: true },
      update: {},
    });
    const data = role.permissions.flatMap((key) => {
      const permissionId = ids.get(key);
      return permissionId ? [{ roleId: saved.id, permissionId }] : [];
    });
    if (data.length) await prisma.rolePermission.createMany({ data, skipDuplicates: true });
  }
}
