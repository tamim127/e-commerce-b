/**
 * Reads captured emails from the API's EmailOutbox table (MAIL_TRANSPORT=outbox) to obtain verification /
 * password-reset tokens. The table and column names are discovered at runtime (A02 owns the schema), so the
 * helper only assumes: one table whose name contains "outbox", with a recipient column and a payload/body column.
 */
import { createRequire } from "node:module";
import path from "node:path";
import { BACKEND, DATABASE_URL } from "./env";

interface PgClient {
  connect(): Promise<void>;
  query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: R[] }>;
  end(): Promise<void>;
}
type PgModule = { Client: new (opts: { connectionString: string }) => PgClient };

const requireFromBackend = createRequire(path.join(BACKEND, "package.json"));

export async function withDb<T>(fn: (client: PgClient) => Promise<T>): Promise<T> {
  const pg = requireFromBackend("pg") as PgModule;
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export interface OutboxMail { table: string; row: Record<string, unknown>; text: string }

/** Latest outbox mail whose row (any column) mentions `email` and, optionally, a template/subject hint. */
export async function latestMailTo(email: string, hint?: RegExp, timeoutMs = 15_000): Promise<OutboxMail> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const found = await withDb(async (db) => {
      const { rows: tables } = await db.query<{ table_name: string }>(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name ILIKE '%outbox%'",
      );
      if (tables.length === 0) throw new Error("No EmailOutbox table found in the API database");
      for (const { table_name: table } of tables) {
        const { rows } = await db.query<Record<string, unknown>>(
          `SELECT * FROM "${table}" t WHERE t::text ILIKE $1 ORDER BY 1 DESC LIMIT 50`,
          [`%${email}%`],
        );
        const sorted = rows
          .map((row) => ({ row, text: JSON.stringify(row), at: Date.parse(String(row.created_at ?? row.createdAt ?? 0)) || 0 }))
          .filter((r) => !hint || hint.test(r.text))
          .sort((a, b) => b.at - a.at);
        if (sorted[0]) return { table, row: sorted[0].row, text: sorted[0].text };
      }
      return null;
    });
    if (found) return found;
    if (Date.now() > deadline) throw new Error(`No outbox mail to ${email}${hint ? ` matching ${hint}` : ""}`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

/** Extracts a token from a link like `...?token=XYZ` or a JSON field `"token":"XYZ"`. */
export function extractToken(text: string): string {
  const unescaped = text.replace(/\\u0026/g, "&").replace(/\\\//g, "/").replace(/\\"/g, '"');
  const m = unescaped.match(/[?&]token=([A-Za-z0-9_\-.~%]+)/) ?? unescaped.match(/"token"\s*:\s*"([^"]+)"/);
  if (!m) throw new Error("No token found in outbox mail");
  return decodeURIComponent(m[1]);
}
