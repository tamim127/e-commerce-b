// Pure helpers of the web launcher (scripts/web-cluster.mjs). No side effects, unit-tested in tests/web-cluster.test.ts.
import { readFileSync } from "node:fs";
import os from "node:os";

export const MB = 1024 * 1024;

/** Memory limit of this container in bytes (cgroup v2, then v1), or null when unlimited/unknown. */
export function readCgroupLimitBytes(read = (p) => readFileSync(p, "utf8")) {
  for (const file of ["/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory/memory.limit_in_bytes"]) {
    try {
      const raw = String(read(file)).trim();
      if (raw === "max") continue;
      const value = Number(raw);
      // cgroup v1 reports a huge number (about 2^63) for "no limit".
      if (Number.isFinite(value) && value > 0 && value < 2 ** 50) return value;
    } catch {
      // not present
    }
  }
  return null;
}

/**
 * How many Next workers fit. Each worker needs its V8 heap cap plus non-heap memory (Buffers, sharp/libvips for the image
 * optimiser, code, stacks: about 160 MB measured/estimated). 85 % of the limit is budgeted, 80 MB goes to the launcher.
 * Never more than the CPU count and never more than `maxAuto` (default 2: the PC also runs the API, DB and the desktop).
 */
export function autoWorkerCount({ limitBytes, heapMb, cpus, maxAuto = 2, nonHeapMb = 160 }) {
  const budgetMb = (limitBytes / MB) * 0.85 - 80;
  const perWorkerMb = heapMb + nonHeapMb;
  const fit = Math.floor(budgetMb / perWorkerMb);
  return Math.max(1, Math.min(fit, cpus, maxAuto));
}

/**
 * Resolves the configuration from the environment. `WEB_WORKERS` = integer or "auto" (default).
 * @param {Record<string, string | undefined>} [env]
 * @param {{ limitBytes?: number | null, totalMem?: number, cpus?: number }} [machine]
 */
export function resolveConfig(env = process.env, { limitBytes = readCgroupLimitBytes(), totalMem = os.totalmem(), cpus = os.availableParallelism?.() ?? os.cpus().length } = {}) {
  const publicPort = Number(env.PORT ?? 3000) || 3000;
  const host = env.HOSTNAME || "0.0.0.0";
  const heapMb = clamp(Number(env.WEB_WORKER_HEAP_MB ?? 384) || 384, 128, 4096);
  const limit = limitBytes ?? totalMem;
  const requested = String(env.WEB_WORKERS ?? "auto").trim().toLowerCase();
  const workers = requested === "auto" || requested === "" ? autoWorkerCount({ limitBytes: limit, heapMb, cpus }) : clamp(Math.floor(Number(requested)) || 1, 1, 16);
  const basePort = Number(env.WEB_WORKER_BASE_PORT ?? publicPort + 1) || publicPort + 1;
  return {
    publicPort,
    host,
    heapMb,
    workers,
    ports: Array.from({ length: workers }, (_, i) => basePort + i),
    maxConnections: clamp(Number(env.WEB_MAX_CONNECTIONS ?? 3000) || 3000, 10, 100000),
    idleTimeoutMs: clamp(Number(env.WEB_IDLE_TIMEOUT_MS ?? 75_000) || 75_000, 1000, 600_000),
    keepAliveMs: clamp(Number(env.WEB_KEEP_ALIVE_MS ?? 65_000) || 65_000, 1000, 600_000),
    probeIntervalMs: clamp(Number(env.WEB_PROBE_INTERVAL_MS ?? 10_000) || 10_000, 500, 600_000),
    probeTimeoutMs: clamp(Number(env.WEB_PROBE_TIMEOUT_MS ?? 10_000) || 10_000, 500, 600_000),
    probeFailuresToKill: clamp(Number(env.WEB_PROBE_FAILURES ?? 3) || 3, 1, 20),
    stopGraceMs: clamp(Number(env.WEB_STOP_GRACE_MS ?? 8_000) || 8_000, 500, 120_000),
    limitMb: Math.round(limit / MB),
  };
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Restart delay: 0.5 s, 1 s, 2 s ... 10 s. The failure counter is reset by the caller after a stable minute. */
export function restartDelayMs(consecutiveFailures) {
  return Math.min(10_000, 500 * 2 ** Math.max(0, consecutiveFailures));
}

/**
 * Picks the healthy worker with the fewest open connections. Ties rotate (`start` = a counter the caller increments), so
 * light sequential traffic spreads over all workers too. Returns -1 when none is healthy.
 */
export function pickWorker(workers, exclude = new Set(), start = 0) {
  let best = -1;
  const n = workers.length;
  for (let k = 0; k < n; k += 1) {
    const i = (start + k) % n;
    const w = workers[i];
    if (!w.healthy || exclude.has(i)) continue;
    if (best === -1 || w.active < workers[best].active) best = i;
  }
  return best;
}
