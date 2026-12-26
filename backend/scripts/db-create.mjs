// Creates a UTF8 database if it does not exist. Usage: node scripts/db-create.mjs <name> [--drop]
// Connects to the server from DB_ADMIN_URL (default: the embedded dev server).
//
// The embedded Windows server initialises its cluster as WIN1252, so a plain CREATE DATABASE
// cannot store Bengali text. Databases are therefore always created from template0 with
// ENCODING 'UTF8' and the C locale (encoding-neutral). An existing database with any other
// encoding is reported; pass --drop to recreate it (destroys its data; only for your own DB).
import pg from "pg";

const name = process.argv[2];
if (!name || !/^[a-z][a-z0-9_]{0,62}$/.test(name)) {
  console.error("usage: node scripts/db-create.mjs <lowercase_db_name> [--drop]");
  process.exit(2);
}
const admin = process.env.DB_ADMIN_URL ?? "postgresql://postgres:postgres@localhost:54329/postgres";
const client = new pg.Client({ connectionString: admin });
await client.connect();
try {
  if (process.argv.includes("--drop")) await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  const { rows } = await client.query("SELECT pg_encoding_to_char(encoding) AS enc FROM pg_database WHERE datname = $1", [name]);
  if (rows.length === 0) {
    await client.query(`CREATE DATABASE "${name}" WITH TEMPLATE template0 ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C'`);
    console.log(`database ${name} created (UTF8)`);
  } else if (rows[0].enc !== "UTF8") {
    console.error(
      `database ${name} exists with encoding ${rows[0].enc}; Bengali text cannot be stored.\n` +
        `Recreate it (drops its data): node scripts/db-create.mjs ${name} --drop`,
    );
    process.exitCode = 1;
  } else {
    console.log(`database ${name} ready (UTF8)`);
  }
} finally {
  await client.end();
}
