// Proves that the embedded dev Postgres runs in UTC: starts a THROWAWAY cluster (temp dir, port 54391, never the shared 54329
// server), stores a timestamp and reads it back. Usage: node scripts/check-dev-db-timezone.mjs   (exit 0 = UTC, 1 = not UTC)
import EmbeddedPostgres from "embedded-postgres";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import { join } from "node:path";
import pg from "pg";
import { DEV_DB_INITDB_FLAGS, DEV_DB_POSTGRES_FLAGS } from "./dev-db-options.mjs";

const port = Number(process.env.CHECK_PGPORT ?? 54391);
const dir = mkdtempSync(join(os.tmpdir(), "kb-tz-"));
const server = new EmbeddedPostgres({
  databaseDir: join(dir, "data"),
  user: "postgres",
  password: "postgres",
  port,
  persistent: false,
  initdbFlags: DEV_DB_INITDB_FLAGS,
  postgresFlags: DEV_DB_POSTGRES_FLAGS,
  onLog: () => {},
  onError: () => {},
});
let ok = false;
try {
  await server.initialise();
  await server.start();
  const client = new pg.Client({ connectionString: `postgresql://postgres:postgres@127.0.0.1:${port}/postgres` });
  await client.connect();
  const zone = (await client.query("SHOW timezone")).rows[0].TimeZone;
  const logZone = (await client.query("SHOW log_timezone")).rows[0].log_timezone;
  // a zone-less timestamp stored and read back must not move; now() must render with +00
  const shown = (await client.query("SELECT now()::text AS n, ('2026-12-24 12:00:00'::timestamp::timestamptz)::text AS t")).rows[0];
  console.log(`timezone=${zone} log_timezone=${logZone} now=${shown.n} zone-less 12:00 stored as ${shown.t}`);
  ok = zone === "UTC" && logZone === "UTC" && shown.t.endsWith("+00");
  await client.end();
} finally {
  await server.stop().catch(() => undefined);
  rmSync(dir, { recursive: true, force: true });
}
console.log(ok ? "OK: the dev database runs in UTC" : "FAIL: the dev database is not in UTC");
process.exit(ok ? 0 : 1);
