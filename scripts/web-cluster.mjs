#!/usr/bin/env node
// KroyBela web launcher (container entrypoint). Runs N copies of the Next.js standalone server and exposes them behind ONE
// address (PORT, default 3000), so cloudflared keeps targeting web:3000. No extra image, no dependency.
//
//   clients -> :3000 (this process, plain TCP balancer, fewest open connections first)
//                 |-> 127.0.0.1:3001  worker 0  (node server.js, V8 heap capped)
//                 |-> 127.0.0.1:3002  worker 1
//
// Why a TCP balancer and not node:cluster: every worker needs its OWN port so that a cache revalidation (POST
// /api/revalidate) can be fanned out to all workers (each worker has its own in-memory "use cache" store). The balancer only
// pipes bytes (no HTTP parsing), so it costs a few percent of one core.
//
// Env: PORT, HOSTNAME, WEB_WORKERS (int | auto), WEB_WORKER_HEAP_MB (384), WEB_WORKER_BASE_PORT, WEB_MAX_CONNECTIONS,
//      WEB_IDLE_TIMEOUT_MS, WEB_KEEP_ALIVE_MS, WEB_PROBE_*, WEB_STOP_GRACE_MS, WEB_APP_DIR, WEB_SERVER_FILE (tests).
// Behaviour: restart a crashed worker with backoff, kill and restart a worker that stops answering HTTP, SIGTERM/SIGINT =
// stop accepting, ask workers to stop, SIGKILL after WEB_STOP_GRACE_MS, exit 0.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { pickWorker, resolveConfig, restartDelayMs } from "./web-cluster-lib.mjs";

const cfg = resolveConfig();
const appDir = path.resolve(process.env.WEB_APP_DIR || process.cwd());
const serverFile = process.env.WEB_SERVER_FILE || path.join(appDir, "server.js");
const standalone = existsSync(serverFile);

const log = (msg, extra = {}) => console.log(JSON.stringify({ t: new Date().toISOString(), src: "web-cluster", msg, ...extra }));

/** @type {{index:number, port:number, healthy:boolean, active:number, child:import('node:child_process').ChildProcess|null, failures:number, startedAt:number, probeFails:number, restarts:number, downUntil:number}[]} */
const workers = cfg.ports.map((port, index) => ({ index, port, healthy: false, active: 0, child: null, failures: 0, startedAt: 0, probeFails: 0, restarts: 0, downUntil: 0 }));
let stopping = false;
let listener = null;
let openConnections = 0;
let rotation = 0;

function spawnWorker(w) {
  const env = {
    ...process.env,
    NODE_ENV: process.env.NODE_ENV || "production",
    PORT: String(w.port),
    HOSTNAME: "127.0.0.1",
    KEEP_ALIVE_TIMEOUT: String(cfg.keepAliveMs),
    // Lets src/app/api/revalidate fan a cache invalidation out to every sibling worker.
    KB_WORKER_INDEX: String(w.index),
    KB_WORKER_PORTS: cfg.ports.join(","),
  };
  const heapArg = `--max-old-space-size=${cfg.heapMb}`;
  // In-process micro-cache for anonymous public pages (scripts/web-microcache.cjs); WEB_MICROCACHE=0 switches it off.
  const microCache = path.join(path.dirname(fileURLToPath(import.meta.url)), "web-microcache.cjs");
  const preload = existsSync(microCache) ? ["--require", microCache] : [];
  const args = standalone ? [heapArg, ...preload, serverFile] : [heapArg, ...preload, path.join(appDir, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(w.port)];
  w.healthy = false;
  w.startedAt = Date.now();
  w.probeFails = 0;
  w.child = spawn(process.execPath, args, { cwd: appDir, env, stdio: ["ignore", "inherit", "inherit"] });
  log("worker started", { worker: w.index, port: w.port, pid: w.child.pid, heapMb: cfg.heapMb });
  w.child.on("error", (err) => log("worker spawn error", { worker: w.index, err: String(err) }));
  w.child.on("exit", (code, signal) => {
    w.healthy = false;
    w.child = null;
    if (stopping) return;
    const stable = Date.now() - w.startedAt > 60_000;
    w.failures = stable ? 0 : w.failures + 1;
    w.restarts += 1;
    const delay = restartDelayMs(w.failures - 1);
    log("worker exited, restarting", { worker: w.index, code, signal, restarts: w.restarts, delayMs: delay });
    setTimeout(() => !stopping && spawnWorker(w), delay).unref?.();
  });
  waitReady(w);
}

/** TCP-connect until the worker accepts, then mark it healthy. */
function waitReady(w) {
  const child = w.child;
  const attempt = () => {
    if (stopping || w.child !== child) return;
    const socket = net.connect({ host: "127.0.0.1", port: w.port });
    socket.once("connect", () => {
      socket.destroy();
      w.healthy = true;
      log("worker ready", { worker: w.index, port: w.port, afterMs: Date.now() - w.startedAt });
      startListener();
    });
    socket.once("error", () => {
      socket.destroy();
      setTimeout(attempt, 250);
    });
  };
  attempt();
}

/** HTTP probe of a cheap route; a hung event loop (CPU spin, deadlock) is invisible to a TCP connect. */
function probeLoop() {
  setInterval(() => {
    for (const w of workers) {
      if (!w.healthy || !w.child) continue;
      const req = http.get({ host: "127.0.0.1", port: w.port, path: "/robots.txt", timeout: cfg.probeTimeoutMs, headers: { "x-kb-probe": "1" } }, (res) => {
        res.resume();
        res.on("end", () => (w.probeFails = 0));
      });
      const fail = () => {
        req.destroy();
        w.probeFails += 1;
        if (w.probeFails >= cfg.probeFailuresToKill && w.child) {
          log("worker unresponsive, killing", { worker: w.index, probeFails: w.probeFails });
          w.healthy = false;
          w.child.kill("SIGKILL");
        }
      };
      req.once("timeout", fail);
      req.once("error", fail);
    }
  }, cfg.probeIntervalMs).unref();
}

function handleClient(client) {
  if (stopping || openConnections >= cfg.maxConnections) {
    client.destroy();
    return;
  }
  openConnections += 1;
  client.setNoDelay(true);
  client.setTimeout(cfg.idleTimeoutMs, () => client.destroy());
  let released = false;
  let current = null;
  const release = () => {
    if (released) return;
    released = true;
    openConnections -= 1;
    if (current) current.active -= 1;
  };
  client.once("close", release);
  client.on("error", () => client.destroy());

  const tried = new Set();
  rotation = (rotation + 1) % workers.length;
  const connect = () => {
    const index = pickWorker(workers, tried, rotation);
    if (index === -1 || client.destroyed) {
      client.destroy();
      return;
    }
    const w = workers[index];
    tried.add(index);
    const upstream = net.connect({ host: "127.0.0.1", port: w.port });
    let connected = false;
    upstream.once("connect", () => {
      connected = true;
      current = w;
      w.active += 1;
      upstream.setNoDelay(true);
      client.pipe(upstream);
      upstream.pipe(client);
    });
    upstream.once("error", () => {
      upstream.destroy();
      if (!connected) {
        w.healthy = false; // the probe/exit handler re-enables it; waitReady marks it healthy again after the restart
        if (w.child) waitReady(w);
        connect();
      } else client.destroy();
    });
    upstream.once("close", () => client.destroy());
    client.once("close", () => upstream.destroy());
  };
  connect();
}

function startListener() {
  if (listener || stopping) return;
  listener = net.createServer({ noDelay: true }, handleClient);
  listener.on("error", (err) => {
    log("listener error", { err: String(err) });
    process.exit(1);
  });
  listener.listen(cfg.publicPort, cfg.host, () => log("listening", { host: cfg.host, port: cfg.publicPort, workers: cfg.workers, heapMb: cfg.heapMb, limitMb: cfg.limitMb }));
}

function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  log("stopping", { signal });
  listener?.close();
  for (const w of workers) w.child?.kill("SIGTERM");
  const deadline = setTimeout(() => {
    for (const w of workers) w.child?.kill("SIGKILL");
    setTimeout(() => process.exit(0), 200).unref();
  }, cfg.stopGraceMs);
  const poll = setInterval(() => {
    if (workers.every((w) => !w.child)) {
      clearInterval(poll);
      clearTimeout(deadline);
      log("stopped");
      process.exit(0);
    }
  }, 100);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("uncaughtException", (err) => log("launcher error", { err: String(err) }));

log("starting", { workers: cfg.workers, heapMb: cfg.heapMb, limitMb: cfg.limitMb, ports: cfg.ports, standalone });
for (const w of workers) spawnWorker(w);
probeLoop();
