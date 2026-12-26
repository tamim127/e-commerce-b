// Creates (or updates) ONE store-wide sale: a FLASH_SALE campaign with the same percentage off every ACTIVE, non-deleted
// product. DRY RUN by default: prints every product with its old -> new price and writes nothing. Pass --apply to write.
//
//   DATABASE_URL=postgresql://... node scripts/create-sale-campaign.mjs \
//       --name "নিউ ইয়ার মেগা সেল" --percent 30 --starts now --ends "2026-12-31 23:59" [--apply]
//
// Options
//   --name <text>        campaign name (max 120 chars). Re-running with the same name UPDATES that campaign, never duplicates.
//   --percent <1-90>     discount in percent (default 30).
//   --starts <time>      "now" or "YYYY-MM-DD HH:mm" (Asia/Dhaka) or an ISO time with offset. Default "now".
//                        For an existing campaign that has already started, "now" keeps its original start.
//   --ends <time>        required, same formats. Must be after the start and in the future.
//   --title <text>       optional storefront title (campaigns.title), --subtitle <text> optional subtitle.
//   --exact-paisa        keep paisa in sale prices (exactly the admin formula). Default: whole Taka (see "Prices").
//   --json               machine-readable report.
//   --apply              write (one transaction). Without it the transaction is READ ONLY and rolled back.
//
// What it writes (the same tables the admin "Campaigns" screen writes, valid for the code of 74605a1 and 777320f alike:
// the campaigns / campaign_products tables, the pricing rules and the storefront reads are identical in both):
//   - campaigns: type FLASH_SALE (the type the storefront shows as the big sale), is_active, starts_at/ends_at in UTC.
//   - campaign_products: one row per product without variants (variant_id NULL) and one row per variant of a product with
//     variants (variant_id set, so each variant gets its own 30% of ITS price; a product-wide row would give every variant
//     the price of the cheapest one). sale_price is a fixed price, as the admin screen stores it. stock_limit NULL.
//   - audit_logs: one "campaign.create" / "campaign.update" row (actor NULL, metadata.source = "create-sale-campaign").
// It NEVER changes products.price / product_variants.price or anything else.
//
// Prices: the admin formula is round(list * (100 - pct) / 100) in paisa. The storefront shows whole Taka, so by default the
// sale price is that amount rounded DOWN to whole Taka (or to the nearest Taka) as long as the shown percentage stays
// exactly --percent; otherwise the exact admin amount is used. A product whose sale price would not be below its list
// price (or would be zero) is skipped and listed.
//
// Safety: refuses when another FLASH_SALE campaign (active, any name) overlaps the window, when more than one campaign
// has this name, when the existing campaign with this name is not a FLASH_SALE, and when the window is invalid.
// A transaction-scoped advisory lock stops two concurrent runs.
//
// Storefront freshness: the API's own read cache expires within 30 s. The Next storefront caches campaign and product
// reads for longer; with STOREFRONT_REVALIDATE_URL and STOREFRONT_REVALIDATE_SECRET set (as in the API container), --apply
// waits 35 s (API cache) and then asks the storefront to revalidate the "campaigns", "products" and "catalog" tags.
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const DHAKA_OFFSET_MIN = 6 * 60; // Asia/Dhaka is UTC+06:00 all year (no DST).

function parseArgs(argv) {
  const out = { percent: 30, starts: "now", apply: false, json: false, exactPaisa: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    const next = () => {
      const v = argv[i + 1];
      if (v === undefined || v.startsWith("--")) throw new Error(`${a} needs a value`);
      i += 1;
      return v;
    };
    if (a === "--apply") out.apply = true;
    else if (a === "--json") out.json = true;
    else if (a === "--exact-paisa") out.exactPaisa = true;
    else if (a === "--name") out.name = next();
    else if (a === "--percent") out.percent = Number(next());
    else if (a === "--starts") out.starts = next();
    else if (a === "--ends") out.ends = next();
    else if (a === "--title") out.title = next();
    else if (a === "--subtitle") out.subtitle = next();
    else if (a === "--help" || a === "-h") out.help = true;
    else throw new Error(`unknown option ${a}`);
  }
  return out;
}

/** "now" | "YYYY-MM-DD HH:mm[:ss]" (Asia/Dhaka) | ISO with Z/offset -> Date (UTC instant). */
export function parseDhakaTime(text, now = new Date()) {
  const t = String(text).trim();
  if (t.toLowerCase() === "now") return now;
  const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(t);
  if (local) {
    const [, y, mo, d, h, mi, s] = local.map((x) => (x === undefined ? 0 : Number(x)));
    const utc = Date.UTC(y, mo - 1, d, h, mi, s) - DHAKA_OFFSET_MIN * 60_000;
    const check = new Date(utc + DHAKA_OFFSET_MIN * 60_000);
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59 || s > 59)
      throw new Error(`invalid date/time: ${t}`);
    return new Date(utc);
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/.test(t)) {
    const d = new Date(t);
    if (!Number.isNaN(d.getTime())) return d;
  }
  throw new Error(`invalid time "${t}": use now, "YYYY-MM-DD HH:mm" (Asia/Dhaka) or ISO 8601 with Z/offset`);
}

export function formatDhaka(date) {
  const d = new Date(date.getTime() + DHAKA_OFFSET_MIN * 60_000);
  return `${d.toISOString().slice(0, 16).replace("T", " ")} Asia/Dhaka`;
}

const toPaisa = (decimal) => Math.round(Number(decimal) * 100);
const paisaToText = (p) => (p / 100).toFixed(2);
/** Displayed percentage, as the storefront computes it (rounded, from Taka amounts). */
const shownPercent = (listPaisa, salePaisa) => Math.round(((listPaisa - salePaisa) / listPaisa) * 100);

/** Sale price in paisa for a list price, or null when no valid discount exists. */
export function salePricePaisa(listPaisa, percent, exactPaisa = false) {
  if (!Number.isInteger(listPaisa) || listPaisa <= 0) return null;
  const exact = Math.round((listPaisa * (100 - percent)) / 100); // CampaignsService.resolveProducts
  const candidates = exactPaisa ? [exact] : [Math.floor(exact / 100) * 100, Math.round(exact / 100) * 100, exact];
  for (const c of candidates) {
    if (c > 0 && c < listPaisa && (c === exact || shownPercent(listPaisa, c) === percent)) return c;
  }
  return null;
}

function usage() {
  return [
    "usage: DATABASE_URL=... node scripts/create-sale-campaign.mjs --name <name> --ends <time> [--starts now|<time>] [--percent 30] [--apply]",
    'times: "YYYY-MM-DD HH:mm" in Asia/Dhaka, or ISO 8601 with Z/offset; --starts also accepts "now".',
  ].join("\n");
}

async function revalidateStorefront(log) {
  const url = process.env.STOREFRONT_REVALIDATE_URL;
  const secret = process.env.STOREFRONT_REVALIDATE_SECRET;
  if (!url || !secret) {
    log("storefront revalidation: not configured (STOREFRONT_REVALIDATE_URL/SECRET); cached pages refresh on their own schedule.");
    return;
  }
  const waitS = Number(process.env.SALE_REVALIDATE_DELAY_S ?? 35);
  log(`storefront revalidation: waiting ${waitS} s for the API read cache, then revalidating...`);
  await new Promise((r) => setTimeout(r, waitS * 1000));
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "x-revalidate-secret": secret },
      body: JSON.stringify({ tags: ["campaigns", "products", "catalog"], reason: "create-sale-campaign" }),
      signal: AbortSignal.timeout(10_000),
    });
    log(`storefront revalidation: HTTP ${res.status}`);
  } catch (err) {
    log(`storefront revalidation failed: ${err instanceof Error ? err.message : err}`);
  }
}

async function main() {
  let opts;
  try {
    opts = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`${err.message}\n${usage()}`);
    return 2;
  }
  if (opts.help) {
    console.log(usage());
    return 0;
  }
  const errors = [];
  if (!process.env.DATABASE_URL) errors.push("DATABASE_URL is required");
  const name = opts.name?.trim();
  if (!name) errors.push("--name is required");
  else if (name.length > 120) errors.push("--name is longer than 120 characters");
  if (!Number.isInteger(opts.percent) || opts.percent < 1 || opts.percent > 90) errors.push("--percent must be a whole number 1-90");
  if (!opts.ends) errors.push("--ends is required");
  if (opts.title && opts.title.length > 200) errors.push("--title is longer than 200 characters");
  if (opts.subtitle && opts.subtitle.length > 300) errors.push("--subtitle is longer than 300 characters");
  const now = new Date();
  let startsAt;
  let endsAt;
  try {
    startsAt = parseDhakaTime(opts.starts, now);
    if (opts.ends) endsAt = parseDhakaTime(opts.ends, now);
  } catch (err) {
    errors.push(err.message);
  }
  if (startsAt && endsAt && startsAt >= endsAt) errors.push("the end must be after the start");
  if (endsAt && endsAt <= now) errors.push("the end is in the past");
  if (errors.length) {
    console.error(`${errors.join("\n")}\n${usage()}`);
    return 2;
  }

  const lines = [];
  const log = (s = "") => (opts.json ? lines.push(s) : console.log(s));
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  let report;
  try {
    await client.query(opts.apply ? "BEGIN" : "BEGIN READ ONLY");
    if (opts.apply) await client.query("SELECT pg_advisory_xact_lock(hashtext('kroybela:create-sale-campaign'))");

    const same = await client.query(
      "SELECT id, type::text AS type, starts_at, ends_at, is_active FROM campaigns WHERE name = $1 ORDER BY created_at",
      [name],
    );
    if (same.rows.length > 1) throw new Refusal(`${same.rows.length} campaigns are named "${name}"; fix them in the admin first.`);
    const existing = same.rows[0] ?? null;
    if (existing && existing.type !== "FLASH_SALE")
      throw new Refusal(`campaign "${name}" exists with type ${existing.type}, not FLASH_SALE; choose another name.`);
    // "now" never moves the start of a campaign that is already running.
    if (existing && opts.starts.trim().toLowerCase() === "now" && existing.starts_at <= now) startsAt = existing.starts_at;

    const overlap = await client.query(
      `SELECT id, name, starts_at, ends_at FROM campaigns
        WHERE type = 'FLASH_SALE' AND is_active AND id <> $1::uuid AND starts_at < $3 AND ends_at > $2
        ORDER BY starts_at`,
      [existing?.id ?? "00000000-0000-0000-0000-000000000000", startsAt, endsAt],
    );
    if (overlap.rows.length > 0) {
      const list = overlap.rows.map((c) => `  - "${c.name}" ${formatDhaka(c.starts_at)} -> ${formatDhaka(c.ends_at)} (${c.id})`).join("\n");
      throw new Refusal(`another active FLASH_SALE campaign overlaps this window:\n${list}\nEnd or deactivate it in the admin first.`);
    }
    const deals = await client.query(
      `SELECT name FROM campaigns WHERE type::text <> 'FLASH_SALE' AND type::text <> 'BANNER' AND is_active AND starts_at < $2 AND ends_at > $1`,
      [startsAt, endsAt],
    );

    const products = await client.query(
      `SELECT p.id, p.slug, p.name, p.price FROM products p
        WHERE p.status = 'ACTIVE' AND p.deleted_at IS NULL
        ORDER BY p.is_featured DESC, p.sold_count DESC, p.created_at DESC, p.id`,
    );
    const variants = await client.query(
      `SELECT v.id, v.product_id, v.sku, v.label, v.price, v.is_active FROM product_variants v
        WHERE v.product_id = ANY($1::uuid[]) ORDER BY v.product_id, v.position, v.id`,
      [products.rows.map((p) => p.id)],
    );
    const byProduct = new Map();
    for (const v of variants.rows) byProduct.set(v.product_id, [...(byProduct.get(v.product_id) ?? []), v]);

    const wanted = [];
    const skipped = [];
    for (const p of products.rows) {
      const vs = byProduct.get(p.id) ?? [];
      const targets = vs.length > 0 ? vs.map((v) => ({ variant: v, list: toPaisa(v.price) })) : [{ variant: null, list: toPaisa(p.price) }];
      for (const t of targets) {
        const sale = salePricePaisa(t.list, opts.percent, opts.exactPaisa);
        const label = t.variant
          ? `${p.name} [${t.variant.label ?? t.variant.sku}${t.variant.is_active ? "" : ", inactive variant"}]`
          : p.name;
        if (sale === null) skipped.push({ productId: p.id, variantId: t.variant?.id ?? null, label, list: t.list });
        else wanted.push({ productId: p.id, variantId: t.variant?.id ?? null, slug: p.slug, label, list: t.list, sale });
      }
    }

    log(`${opts.apply ? "APPLY" : "DRY RUN (nothing is written; add --apply to write)"}`);
    log(`campaign: "${name}" (FLASH_SALE) ${existing ? `UPDATE ${existing.id}` : "NEW"}`);
    log(`window:   ${formatDhaka(startsAt)} -> ${formatDhaka(endsAt)}  (UTC ${startsAt.toISOString()} -> ${endsAt.toISOString()})`);
    log(
      `discount: ${opts.percent}% on ${products.rows.length} active products (${wanted.length} price rows${skipped.length ? `, ${skipped.length} skipped` : ""})`,
    );
    if (deals.rows.length)
      log(`note: other running campaigns overlap (${deals.rows.map((d) => d.name).join(", ")}); the lowest price wins per product.`);
    log("");
    for (const w of wanted) log(`  ${w.label}: ৳${paisaToText(w.list)} -> ৳${paisaToText(w.sale)} (-${shownPercent(w.list, w.sale)}%)`);
    for (const s of skipped) log(`  SKIPPED ${s.label}: ৳${paisaToText(s.list)} (no valid ${opts.percent}% price)`);
    if (wanted.length === 0) throw new Refusal("no product can be discounted; nothing to do.");

    let campaignId = existing?.id ?? null;
    const counts = { inserted: 0, updated: 0, deleted: 0 };
    if (opts.apply) {
      const at = new Date();
      if (existing) {
        await client.query(
          `UPDATE campaigns SET starts_at = $2, ends_at = $3, is_active = true,
             title = COALESCE($4, title), subtitle = COALESCE($5, subtitle), updated_at = $6 WHERE id = $1`,
          [existing.id, startsAt, endsAt, opts.title ?? null, opts.subtitle ?? null, at],
        );
      } else {
        campaignId = randomUUID();
        await client.query(
          `INSERT INTO campaigns (id, type, name, title, subtitle, starts_at, ends_at, is_active, position, created_at, updated_at)
           VALUES ($1, 'FLASH_SALE', $2, $3, $4, $5, $6, true, 0, $7, $7)`,
          [campaignId, name, opts.title ?? null, opts.subtitle ?? null, startsAt, endsAt, at],
        );
      }
      const rows = await client.query("SELECT id, product_id, variant_id FROM campaign_products WHERE campaign_id = $1", [campaignId]);
      const key = (productId, variantId) => `${productId}:${variantId ?? ""}`;
      const current = new Map(rows.rows.map((r) => [key(r.product_id, r.variant_id), r.id]));
      for (const [position, w] of wanted.entries()) {
        const id = current.get(key(w.productId, w.variantId));
        if (id) {
          // sold_count is kept (same as the admin update).
          await client.query(
            "UPDATE campaign_products SET sale_price = $2, stock_limit = NULL, position = $3, updated_at = $4 WHERE id = $1",
            [id, paisaToText(w.sale), position, at],
          );
          current.delete(key(w.productId, w.variantId));
          counts.updated += 1;
        } else {
          await client.query(
            `INSERT INTO campaign_products (id, campaign_id, product_id, variant_id, sale_price, stock_limit, sold_count, position, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, NULL, 0, $6, $7, $7)`,
            [randomUUID(), campaignId, w.productId, w.variantId, paisaToText(w.sale), position, at],
          );
          counts.inserted += 1;
        }
      }
      for (const id of current.values()) {
        await client.query("DELETE FROM campaign_products WHERE id = $1", [id]);
        counts.deleted += 1;
      }
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, metadata, created_at)
         VALUES ($1, NULL, $2, 'Campaign', $3, $4::jsonb, $5)`,
        [
          randomUUID(),
          existing ? "campaign.update" : "campaign.create",
          campaignId,
          JSON.stringify({
            source: "create-sale-campaign",
            name,
            type: "FLASH_SALE",
            percent: opts.percent,
            products: products.rows.length,
            rows: wanted.length,
            ...counts,
          }),
          at,
        ],
      );
      await client.query("COMMIT");
      log("");
      log(
        `DONE: campaign ${campaignId} ${existing ? "updated" : "created"}; price rows inserted ${counts.inserted}, updated ${counts.updated}, removed ${counts.deleted}.`,
      );
      log("Base prices of products and variants were not changed.");
    } else {
      await client.query("ROLLBACK");
      log("");
      log("DRY RUN finished: nothing was written.");
    }
    report = {
      ok: true,
      applied: opts.apply,
      campaignId,
      action: existing ? "update" : "create",
      name,
      percent: opts.percent,
      startsAt: startsAt.toISOString(),
      endsAt: endsAt.toISOString(),
      products: products.rows.length,
      rows: wanted.map((w) => ({
        productId: w.productId,
        variantId: w.variantId,
        slug: w.slug,
        label: w.label,
        listPrice: w.list / 100,
        salePrice: w.sale / 100,
      })),
      skipped: skipped.map((s) => ({ ...s, list: s.list / 100 })),
      ...(opts.apply ? { counts } : {}),
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    if (err instanceof Refusal) {
      if (opts.json) console.log(JSON.stringify({ ok: false, refused: err.message, log: lines }, null, 2));
      else console.error(`REFUSED: ${err.message}`);
      return 1;
    }
    throw err;
  } finally {
    await client.end();
  }
  if (opts.apply) await revalidateStorefront(log);
  if (opts.json) console.log(JSON.stringify({ ...report, log: lines }, null, 2));
  return 0;
}

class Refusal extends Error {}

const isMain = Boolean(process.argv[1]) && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      console.error(err);
      process.exitCode = 1;
    },
  );
}
