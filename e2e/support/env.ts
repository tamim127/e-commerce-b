/**
 * Shared E2E environment (Agent 09). Everything is overridable by env vars so the same suite runs against
 * locally started servers (default), already running servers, or a deployed test environment.
 *
 *   E2E_BASE_URL   storefront origin. When set, the global setup does NOT start any server.
 *   E2E_API_URL    API origin (no /api/v1). Defaults to E2E_BASE_URL (same-origin rewrite) when reusing.
 *   E2E_MODE       "production" (default: real backend) | "demo" (storefront demo mode, backend-only journeys skip).
 *   E2E_DATABASE_URL  DB of the API under test, used to read EmailOutbox tokens (default kb_a09).
 */
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(__dirname, "..", "..");
export const BACKEND = path.join(ROOT, "backend");
export const ARTIFACTS = path.join(ROOT, "qa-reports", "fullstack", "artifacts");

export const API_PORT = Number(process.env.E2E_API_PORT ?? 4109);
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3209);

export const REUSE = Boolean(process.env.E2E_BASE_URL);
export const BASE_URL = (process.env.E2E_BASE_URL ?? `http://localhost:${WEB_PORT}`).replace(/\/$/, "");
export const API_ORIGIN = (process.env.E2E_API_URL ?? (REUSE ? BASE_URL : `http://localhost:${API_PORT}`)).replace(/\/$/, "");
export const API = `${API_ORIGIN}/api/v1`;

export const MODE: "production" | "demo" = process.env.E2E_MODE === "demo" ? "demo" : "production";
export const IS_BACKEND_MODE = MODE === "production";

export const DB_NAME = process.env.E2E_DB_NAME ?? "kb_a09";
export const DB_SERVER = process.env.E2E_DB_SERVER ?? "postgresql://postgres:postgres@localhost:54329";
export const DATABASE_URL = process.env.E2E_DATABASE_URL ?? `${DB_SERVER}/${DB_NAME}`;

/**
 * Unique, sortable run id shared by every Playwright process of one run. The config is evaluated by more than one
 * process, so the first one writes the id to a small file that later loads reuse for 5 minutes.
 */
export function runId(): string {
  if (process.env.E2E_RUN_ID) return process.env.E2E_RUN_ID;
  const file = path.join(ARTIFACTS, ".a09-run-id");
  try {
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs < 5 * 60_000) {
      process.env.E2E_RUN_ID = fs.readFileSync(file, "utf8").trim();
      return process.env.E2E_RUN_ID;
    }
  } catch {
    /* first load */
  }
  process.env.E2E_RUN_ID = new Date().toISOString().replace(/[:.]/g, "-");
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  fs.writeFileSync(file, process.env.E2E_RUN_ID);
  return process.env.E2E_RUN_ID;
}

/** Synthetic accounts only (`*@example.test`), never real customer data. */
export function uniqueEmail(tag: string): string {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `e2e-${tag}-${Date.now().toString(36)}-${rnd}@example.test`;
}

/** Synthetic valid Bangladeshi mobile number (017 + 8 digits). */
export function uniquePhone(): string {
  return `017${String(Math.floor(Math.random() * 1e8)).padStart(8, "0")}`;
}

export const TEST_PASSWORD = "E2eTest1234";

/**
 * Shared secret of POST /api/revalidate between the suite's own API and storefront (test value, not a real credential).
 * When reusing servers, set E2E_REVALIDATE_SECRET to the storefront's STOREFRONT_REVALIDATE_SECRET.
 */
export const REVALIDATE_SECRET = process.env.E2E_REVALIDATE_SECRET ?? "e2e-only-revalidate-secret-0000";

/**
 * Password of the synthetic seed accounts (admin@, catalog-manager@, order-manager@, support@, customer@example.test)
 * in the suite's own throwaway DB. Test value only; override with E2E_STAFF_PASSWORD (must match the seeded DB
 * when reusing servers).
 */
export const STAFF_PASSWORD = process.env.E2E_STAFF_PASSWORD ?? "Qa-Local-Staff-2026";

/** Called by the global teardown so the next run gets a fresh id. */
export function clearRunId(): void {
  fs.rmSync(path.join(ARTIFACTS, ".a09-run-id"), { force: true });
}
