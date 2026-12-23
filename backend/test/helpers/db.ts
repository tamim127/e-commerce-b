import type { PrismaService } from "../../src/prisma/prisma.service";

/** Tables never truncated: Prisma's migration ledger. */
const ALWAYS_KEEP = ["_prisma_migrations"];

/**
 * Empties every table in the `public` schema (RESTART IDENTITY CASCADE). Refuses to run against a database
 * whose name does not look like a test/agent database, so it can never wipe kb_dev or production.
 * `except` keeps reference tables, e.g. `truncateAll(prisma, { except: ["roles", "permissions", "role_permissions"] })`.
 */
export async function truncateAll(prisma: PrismaService, opts: { except?: string[] } = {}): Promise<void> {
  const [{ db }] = await prisma.$queryRaw<{ db: string }[]>`SELECT current_database() AS db`;
  if (!/^kb_(a\d{2}|test_[a-z0-9_]+|test)$/.test(db)) {
    throw new Error(`truncateAll refused: database "${db}" is not an agent/test database (kb_aNN, kb_test_*)`);
  }
  const keep = new Set([...ALWAYS_KEEP, ...(opts.except ?? [])]);
  const rows = await prisma.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`;
  const tables = rows.map((r) => r.tablename).filter((t) => !keep.has(t));
  if (!tables.length) return;
  const list = tables.map((t) => `"public"."${t.replace(/"/g, '""')}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
