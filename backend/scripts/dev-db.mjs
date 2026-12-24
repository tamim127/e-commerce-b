// Starts a local PostgreSQL (embedded-postgres, no Docker needed) for development and test runs.
// Usage: node scripts/dev-db.mjs            (foreground; Ctrl+C stops it)
// Env:   PGPORT (default 54329), PGDATA_DIR (default ./.pgdata)
import EmbeddedPostgres from "embedded-postgres";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { DEV_DB_INITDB_FLAGS, DEV_DB_POSTGRES_FLAGS } from "./dev-db-options.mjs";

const port = Number(process.env.PGPORT ?? 54329);
const databaseDir = resolve(process.env.PGDATA_DIR ?? ".pgdata");
const pg = new EmbeddedPostgres({
  databaseDir,
  user: "postgres",
  password: "postgres",
  port,
  persistent: true,
  // UTF8 cluster and UTC session time zone: see dev-db-options.mjs (existing clusters keep their encoding; the time zone applies on every start).
  initdbFlags: DEV_DB_INITDB_FLAGS,
  postgresFlags: DEV_DB_POSTGRES_FLAGS,
  onLog: () => {},
  onError: (e) => console.error(String(e)),
});
if (!existsSync(resolve(databaseDir, "PG_VERSION"))) await pg.initialise();
await pg.start();
console.log(`postgres ready on postgresql://postgres:postgres@localhost:${port}`);
const stop = async () => {
  await pg.stop();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
