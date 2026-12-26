import { defineConfig } from "prisma/config";

// Shadow DB for `prisma migrate dev` (A02 only). It must be UTF8: the embedded Windows
// server's template1 is WIN1252, so Prisma's auto-created shadow DB cannot hold Bengali text.
// Create it once with: node scripts/db-create.mjs kb_dev_shadow
const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54329/kb_dev_shadow";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: {
    url: process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54329/kb_dev",
    shadowDatabaseUrl,
  },
});
