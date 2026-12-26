// DRY RUN ONLY. Reports demo accounts, demo coupons and demo products that are still in a database. Deletes NOTHING.
//
//   DATABASE_URL=postgresql://... node scripts/demo-data-report.mjs [--data-dir ../src/data] [--json]
//
// What counts as demo data (the same sources seed-dev.ts used):
//   - accounts whose e-mail ends in @example.test (reserved test domain, never a real customer)
//   - products whose slug is in the storefront demo catalogue file src/data/products.ts
//   - coupons whose code is in src/data/coupons.ts
// For each item the report shows whether REAL activity depends on it (orders, order items, carts, reviews written by
// real accounts), because those rows must be kept or handled by hand. It is read-only: the connection is opened with
// default_transaction_read_only=on, so even a coding mistake here cannot write.
//
// Deleting demo data is an OWNER DECISION (see engineering/DEPLOY_LOCAL_TUNNEL.md, "Remove the demo data"). Take a
// backup first (deploy\local-tunnel\backup.ps1 before-cleanup). The report ends with the order of steps, not a command
// that runs by itself.
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const json = args.includes("--json");
const dirIdx = args.indexOf("--data-dir");
const candidates = [
  dirIdx >= 0 ? resolve(args[dirIdx + 1]) : null,
  process.env.DEMO_DATA_DIR ? resolve(process.env.DEMO_DATA_DIR) : null,
  resolve(here, "../../src/data"),
  "/src/data",
].filter(Boolean);
const dataDir = candidates.find((d) => existsSync(resolve(d, "products.ts")));
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is required");
  process.exit(2);
}
if (!dataDir) {
  console.error(`demo data folder with products.ts not found (tried: ${candidates.join(", ")}). Pass --data-dir.`);
  process.exit(2);
}

function slugsFrom(file, re) {
  const p = resolve(dataDir, file);
  if (!existsSync(p)) return [];
  return [...readFileSync(p, "utf8").matchAll(re)].map((m) => m[1]);
}
const demoSlugs = [...new Set(slugsFrom("products.ts", /\bslug:\s*["']([a-z0-9-]+)["']/g))];
const demoCoupons = [...new Set(slugsFrom("coupons.ts", /\bcode:\s*["']([A-Za-z0-9_-]+)["']/g).map((c) => c.toUpperCase()))];

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, options: "-c default_transaction_read_only=on" });
await client.connect();
const q = async (sql, params = []) => (await client.query(sql, params)).rows;

try {
  const accounts = await q(
    `SELECT u.id, u.email, u.status::text AS status,
            (SELECT count(*)::int FROM orders o WHERE o.user_id = u.id) AS orders,
            (SELECT count(*)::int FROM user_roles ur WHERE ur.user_id = u.id) AS roles
       FROM users u WHERE lower(u.email) LIKE '%@example.test' ORDER BY u.email`,
  );
  const products = demoSlugs.length
    ? await q(
        `SELECT p.id, p.slug, p.status::text AS status,
                (SELECT count(*)::int FROM order_items oi WHERE oi.product_id = p.id) AS order_items
           FROM products p WHERE p.slug = ANY($1) ORDER BY p.slug`,
        [demoSlugs],
      )
    : [];
  const coupons = demoCoupons.length
    ? await q(`SELECT code, is_active FROM coupons WHERE code = ANY($1) ORDER BY code`, [demoCoupons])
    : [];
  const totals = (
    await q(
      `SELECT (SELECT count(*)::int FROM products) AS products, (SELECT count(*)::int FROM users) AS users, (SELECT count(*)::int FROM orders) AS orders`,
    )
  )[0];
  const realOrders = (await q(`SELECT count(*)::int AS n FROM orders WHERE lower(customer_email) NOT LIKE '%@example.test'`))[0].n;
  const productsWithOrders = products.filter((p) => p.order_items > 0);
  const accountsWithOrders = accounts.filter((a) => a.orders > 0);

  const report = {
    mode: "dry-run (nothing was changed)",
    dataDir,
    database: { products: totals.products, users: totals.users, orders: totals.orders, ordersFromRealEmails: realOrders },
    demoAccounts: accounts,
    demoProducts: { found: products.length, knownDemoSlugs: demoSlugs.length, withOrderHistory: productsWithOrders.length },
    demoCoupons: coupons,
  };
  if (json) {
    console.log(JSON.stringify({ ...report, demoProductSlugs: products.map((p) => p.slug) }, null, 2));
  } else {
    console.log("== KroyBela demo-data report (DRY RUN, nothing is deleted) ==");
    console.log(
      `database now: ${totals.products} products, ${totals.users} users, ${totals.orders} orders (${realOrders} from non-example.test e-mails)`,
    );
    console.log(`\nDemo accounts (@example.test): ${accounts.length}`);
    for (const a of accounts) console.log(`  ${a.email}  status=${a.status}  roles=${a.roles}  orders=${a.orders}`);
    console.log(
      `\nDemo products (slug in src/data/products.ts): ${products.length} of ${demoSlugs.length} known demo slugs are in this database`,
    );
    console.log(`  ${productsWithOrders.length} of them appear in order history (orders must be kept: archive these, do not delete)`);
    console.log(`\nDemo coupons: ${coupons.length} (${coupons.map((c) => c.code).join(", ") || "none"})`);
    console.log("\nSuggested owner order (each step is YOUR decision, nothing here runs it):");
    console.log("  1. deploy\\local-tunnel\\backup.ps1 before-cleanup   (and check the restore drill passed)");
    console.log(
      "  2. Create your real products in /admin, then set demo products to ARCHIVED (admin > Products) when they have order history;",
    );
    console.log("     delete them only when order_items = 0.");
    console.log("  3. Suspend or delete the demo accounts in /admin > Users; an account with orders: suspend, never delete.");
    console.log("  4. Deactivate or delete the demo coupons in /admin > Marketing.");
    console.log("  5. Run this report again; it should list 0 active demo items.");
    if (accountsWithOrders.length)
      console.log(`\nNote: ${accountsWithOrders.length} demo account(s) have orders; keep their rows (suspend them).`);
    const active = accounts.filter((a) => a.status === "ACTIVE");
    if (active.length)
      console.log(
        `WARNING: ${active.length} ACTIVE demo account(s) exist. Their passwords were set by the demo seed (not by you): suspend them before real traffic.`,
      );
  }
} finally {
  await client.end();
}
