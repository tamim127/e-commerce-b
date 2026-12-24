/**
 * Starts (and later stops) ONLY the servers this suite owns: the API on 4109 against DB kb_a09 and the
 * production-mode Next build (.next-a09) on 3209. PIDs are recorded in a state file; teardown kills exactly
 * those PIDs (process tree) and nothing else. Commands are spawned without a shell so the PID is the real one.
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { API_PORT, ARTIFACTS, BACKEND, DATABASE_URL, DB_NAME, REVALIDATE_SECRET, ROOT, STAFF_PASSWORD, WEB_PORT, runId } from "./env";

export const STATE_FILE = path.join(ARTIFACTS, ".a09-servers.json");
export const A09_API_DIST = path.join(BACKEND, "test", "qa", ".dist-a09");
export const A09_NEXT_DIST = ".next-a09";

interface StartedProcess { name: string; pid: number; log: string }
interface State { runId: string; processes: StartedProcess[]; createdDirs: string[] }

const node = process.execPath;
const bin = {
  next: path.join(ROOT, "node_modules", "next", "dist", "bin", "next"),
  prisma: path.join(BACKEND, "node_modules", "prisma", "build", "index.js"),
  tsx: path.join(BACKEND, "node_modules", "tsx", "dist", "cli.mjs"),
  nest: path.join(BACKEND, "node_modules", "@nestjs", "cli", "bin", "nest.js"),
};

function logDir(): string {
  const dir = path.join(ARTIFACTS, `run-${runId()}`, "server-logs");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function readState(): State {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8")) as State;
  } catch {
    return { runId: runId(), processes: [], createdDirs: [] };
  }
}

function writeState(state: State) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

/** Runs a command to completion (no shell); throws with the log path on failure. */
export function runStep(name: string, args: string[], cwd: string, env: Record<string, string | undefined>): void {
  const log = path.join(logDir(), `${name}.log`);
  const res = spawnSync(node, args, { cwd, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  fs.writeFileSync(log, `$ node ${args.join(" ")}\n\n${res.stdout ?? ""}\n--- stderr ---\n${res.stderr ?? ""}`);
  if (res.status !== 0) throw new Error(`[e2e setup] step "${name}" failed (exit ${res.status}). Log: ${log}`);
}

function startDaemon(state: State, name: string, args: string[], cwd: string, env: Record<string, string | undefined>): ChildProcess {
  const log = path.join(logDir(), `${name}.log`);
  const out = fs.openSync(log, "a");
  const child = spawn(node, args, { cwd, env: { ...process.env, ...env }, stdio: ["ignore", out, out], windowsHide: true });
  if (!child.pid) throw new Error(`[e2e setup] could not start ${name}`);
  state.processes.push({ name, pid: child.pid, log });
  writeState(state);
  return child;
}

export async function waitForUrl(url: string, timeoutMs: number, child?: ChildProcess): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastError = "";
  while (Date.now() < deadline) {
    if (child && child.exitCode !== null) throw new Error(`[e2e setup] process exited (${child.exitCode}) before ${url} was ready`);
    try {
      const res = await fetch(url, { redirect: "manual" });
      if (res.status < 500) return;
      lastError = `HTTP ${res.status}`;
    } catch (error) {
      lastError = String(error);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`[e2e setup] ${url} not ready after ${timeoutMs} ms (${lastError})`);
}

async function portInUse(port: number): Promise<boolean> {
  try {
    await fetch(`http://localhost:${port}/`, { signal: AbortSignal.timeout(2000) });
    return true;
  } catch {
    return false;
  }
}

export async function startBackend(state: State): Promise<void> {
  if (await portInUse(API_PORT)) throw new Error(`[e2e setup] port ${API_PORT} is busy. Set E2E_BASE_URL/E2E_API_URL to reuse a server, or free the port.`);
  if (!fs.existsSync(path.join(BACKEND, "src", "main.ts"))) throw new Error("[e2e setup] backend/src/main.ts does not exist yet (Agent 01). Use E2E_MODE=demo or wait.");
  const env: Record<string, string> = {
    NODE_ENV: "test",
    PORT: String(API_PORT),
    DATABASE_URL,
    WEB_ORIGIN: `http://localhost:${WEB_PORT}`,
    APP_URL: `http://localhost:${WEB_PORT}`,
    COOKIE_SECURE: "false",
    MAIL_TRANSPORT: "outbox",
    LOG_LEVEL: "warn",
    // Browser journeys from one IP (and SSR calls from the Next server) would trip the per-IP limits; the limits
    // themselves are verified by backend/test/qa/qa-rate-limit against an instance with throttling ON.
    THROTTLE_ENABLED: process.env.E2E_THROTTLE_ENABLED ?? "false",
    // Local test DB only (synthetic *@example.test accounts from prisma/seed-dev.ts).
    SEED_DEV_PASSWORD: STAFF_PASSWORD,
    SEED_STAFF_PASSWORD: STAFF_PASSWORD,
    // Simulated sandbox provider: no money moves, refused when NODE_ENV=production. Test-only secret, not a real credential.
    PAYMENT_SANDBOX_ENABLED: "true",
    PAYMENT_SANDBOX_SECRET: process.env.E2E_SANDBOX_SECRET ?? "e2e-only-sandbox-secret-0000",
    // Campaign/catalogue writes expire the storefront cache at once (sale spec), as in production.
    STOREFRONT_REVALIDATE_URL: `http://localhost:${WEB_PORT}/api/revalidate`,
    STOREFRONT_REVALIDATE_SECRET: REVALIDATE_SECRET,
  };
  if (process.env.E2E_KEEP_DB !== "1") {
    runStep("db-drop-create", [path.join(BACKEND, "scripts", "db-create.mjs"), DB_NAME, "--drop"], BACKEND, env);
  } else {
    runStep("db-create", [path.join(BACKEND, "scripts", "db-create.mjs"), DB_NAME], BACKEND, env);
  }
  // `prisma generate` is NOT run here: the generated client in backend/src/generated is shared (A02 owns it).
  runStep("prisma-migrate-deploy", [bin.prisma, "migrate", "deploy"], BACKEND, env);
  if (fs.existsSync(path.join(BACKEND, "prisma", "seed.ts"))) runStep("seed", [bin.tsx, "prisma/seed.ts"], BACKEND, env);
  if (fs.existsSync(path.join(BACKEND, "prisma", "seed-dev.ts"))) runStep("seed-dev", [bin.tsx, "prisma/seed-dev.ts"], BACKEND, { ...env, NODE_ENV: "development", SEED_DEMO_CATALOGUE: "1" });
  if (process.env.E2E_SKIP_API_BUILD !== "1" || !fs.existsSync(path.join(A09_API_DIST, "main.js"))) {
    runStep("api-build", [bin.nest, "build", "-p", "test/qa/tsconfig.a09-build.json"], BACKEND, env);
    state.createdDirs.push(A09_API_DIST);
    writeState(state);
  }
  const child = startDaemon(state, "api", [path.join(A09_API_DIST, "main.js")], BACKEND, env);
  await waitForUrl(`http://localhost:${API_PORT}/health`, 90_000, child);
}

export async function startWeb(state: State, mode: "production" | "demo"): Promise<void> {
  if (await portInUse(WEB_PORT)) throw new Error(`[e2e setup] port ${WEB_PORT} is busy. Set E2E_BASE_URL to reuse a server, or free the port.`);
  const env: Record<string, string> = {
    NODE_ENV: "production",
    NEXT_DIST_DIR: A09_NEXT_DIST,
    NEXT_PUBLIC_APP_MODE: mode,
    NEXT_TELEMETRY_DISABLED: "1",
    NEXT_PUBLIC_SITE_URL: `http://localhost:${WEB_PORT}`,
    STOREFRONT_REVALIDATE_SECRET: REVALIDATE_SECRET,
  };
  if (mode === "production") env.API_INTERNAL_URL = `http://localhost:${API_PORT}`;
  const buildMarker = path.join(ROOT, A09_NEXT_DIST, `.a09-mode-${mode}`);
  if (process.env.E2E_SKIP_WEB_BUILD !== "1" || !fs.existsSync(buildMarker)) {
    runStep(`web-build-${mode}`, [bin.next, "build"], ROOT, env);
    fs.writeFileSync(buildMarker, new Date().toISOString());
    state.createdDirs.push(path.join(ROOT, A09_NEXT_DIST));
    writeState(state);
  } else {
    // A reused build keeps the pages the previous run regenerated at request time (route cache) and Next's data
    // cache. They were rendered against the previous database (other product ids and prices): start every run empty.
    for (const dir of [path.join(ROOT, A09_NEXT_DIST, "server", "route-cache"), path.join(ROOT, A09_NEXT_DIST, "cache")]) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
  const child = startDaemon(state, "web", [bin.next, "start", "-p", String(WEB_PORT)], ROOT, env);
  await waitForUrl(`http://localhost:${WEB_PORT}/`, 120_000, child);
}

/** Kills only the recorded PIDs (and their child trees). */
export function stopRecorded(): void {
  const state = readState();
  for (const p of state.processes) {
    try {
      if (process.platform === "win32") spawnSync("taskkill", ["/PID", String(p.pid), "/T", "/F"], { stdio: "ignore" });
      else process.kill(p.pid, "SIGTERM");
    } catch {
      /* already gone */
    }
  }
  if (process.env.E2E_KEEP_BUILDS !== "1") {
    for (const dir of state.createdDirs) fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.rmSync(STATE_FILE, { force: true });
}

export function newState(): State {
  const state: State = { runId: runId(), processes: [], createdDirs: [] };
  writeState(state);
  return state;
}
