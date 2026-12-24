// Launcher tests (scripts/web-cluster.mjs): sizing maths, balancing across workers, restart after a crash, graceful stop.
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { autoWorkerCount, pickWorker, readCgroupLimitBytes, resolveConfig, restartDelayMs } from "../scripts/web-cluster-lib.mjs";

const MB = 1024 * 1024;

describe("worker sizing", () => {
  it("fits the worker count into the memory limit (heap 384 MB + 160 MB non-heap each)", () => {
    expect(autoWorkerCount({ limitBytes: 1536 * MB, heapMb: 384, cpus: 12 })).toBe(2);
    expect(autoWorkerCount({ limitBytes: 768 * MB, heapMb: 384, cpus: 12 })).toBe(1);
    expect(autoWorkerCount({ limitBytes: 512 * MB, heapMb: 384, cpus: 12 })).toBe(1); // never below 1
    expect(autoWorkerCount({ limitBytes: 16384 * MB, heapMb: 384, cpus: 12 })).toBe(2); // capped by maxAuto
    expect(autoWorkerCount({ limitBytes: 16384 * MB, heapMb: 384, cpus: 12, maxAuto: 4 })).toBe(4);
    expect(autoWorkerCount({ limitBytes: 16384 * MB, heapMb: 384, cpus: 1, maxAuto: 4 })).toBe(1); // capped by CPUs
  });
  it("reads the cgroup limit and ignores 'max' and the v1 unlimited value", () => {
    expect(readCgroupLimitBytes(() => "1610612736\n")).toBe(1610612736);
    expect(readCgroupLimitBytes(() => "max\n")).toBeNull();
    expect(readCgroupLimitBytes(() => "9223372036854771712")).toBeNull();
    expect(
      readCgroupLimitBytes(() => {
        throw new Error("ENOENT");
      }),
    ).toBeNull();
  });
  it("resolves env: explicit WEB_WORKERS wins, ports follow PORT, values are clamped", () => {
    const base = { limitBytes: 1536 * MB, totalMem: 16384 * MB, cpus: 12 };
    expect(resolveConfig({ PORT: "3000" }, base)).toMatchObject({ publicPort: 3000, workers: 2, ports: [3001, 3002], heapMb: 384 });
    expect(resolveConfig({ PORT: "3000", WEB_WORKERS: "3", WEB_WORKER_HEAP_MB: "256" }, base)).toMatchObject({ workers: 3, ports: [3001, 3002, 3003], heapMb: 256 });
    expect(resolveConfig({ WEB_WORKERS: "1" }, base).workers).toBe(1);
    expect(resolveConfig({ WEB_WORKERS: "999" }, base).workers).toBe(16);
    expect(resolveConfig({ WEB_WORKERS: "nonsense" }, base).workers).toBe(1);
    expect(resolveConfig({ WEB_WORKER_HEAP_MB: "1" }, base).heapMb).toBe(128);
  });
  it("backs off restarts and picks the least busy healthy worker", () => {
    expect([0, 1, 2, 3, 10].map(restartDelayMs)).toEqual([500, 1000, 2000, 4000, 10000]);
    const w = (healthy: boolean, active: number) => ({ healthy, active });
    expect(pickWorker([w(true, 5), w(true, 2), w(true, 2)])).toBe(1);
    expect(pickWorker([w(true, 2), w(true, 2)], new Set(), 1)).toBe(1); // ties rotate
    expect(pickWorker([w(false, 0), w(true, 9)])).toBe(1);
    expect(pickWorker([w(true, 1), w(true, 0)], new Set([1]))).toBe(0);
    expect(pickWorker([w(false, 0)])).toBe(-1);
  });
});

const BASE = 38700;
let dir = "";
let launcher: ChildProcess | null = null;
const logLines: string[] = [];

function get(pathname: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.get({ host: "127.0.0.1", port: BASE, path: pathname, agent: false, timeout: 3000 }, (res) => {
      let body = "";
      res.on("data", (c) => (body += c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on("error", reject);
    req.on("timeout", () => req.destroy(new Error("timeout")));
  });
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn: () => Promise<boolean>, ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await fn().catch(() => false)) return true;
    await sleep(150);
  }
  return false;
}

describe("launcher process", () => {
  beforeAll(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "kb-cluster-"));
    writeFileSync(path.join(dir, "package.json"), '{"type":"commonjs"}'); // a parent package.json may say "module"
    writeFileSync(
      path.join(dir, "server.js"),
      `const http=require("http");
http.createServer((req,res)=>{ if(req.url==="/crash"){process.exit(1)} res.setHeader("content-type","application/json"); res.end(JSON.stringify({pid:process.pid,idx:process.env.KB_WORKER_INDEX,ports:process.env.KB_WORKER_PORTS,host:process.env.HOSTNAME,heap:process.execArgv.join(" ")})) }).listen(Number(process.env.PORT),"127.0.0.1");
process.on("SIGTERM",()=>process.exit(0));`,
    );
    launcher = spawn(process.execPath, [path.resolve("scripts/web-cluster.mjs")], {
      env: { ...process.env, PORT: String(BASE), HOSTNAME: "127.0.0.1", WEB_WORKERS: "2", WEB_WORKER_HEAP_MB: "200", WEB_APP_DIR: dir, WEB_PROBE_INTERVAL_MS: "600000" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    launcher.stdout!.on("data", (d) => logLines.push(...String(d).split("\n").filter(Boolean)));
    expect(await waitFor(async () => (await get("/")).status === 200, 15_000)).toBe(true);
  }, 30_000);

  afterAll(() => {
    // Windows has no SIGTERM: kill the launcher together with its workers.
    if (launcher?.pid && process.platform === "win32") spawn("taskkill", ["/PID", String(launcher.pid), "/T", "/F"], { stdio: "ignore" });
    else launcher?.kill("SIGKILL");
    try {
      if (dir) rmSync(dir, { recursive: true, force: true });
    } catch {
      // Windows: the workers still hold the folder for a moment; the OS temp cleaner removes it.
    }
  });

  it("serves through both workers under one port, with env, heap cap and loopback binding", async () => {
    await waitFor(async () => logLines.filter((l) => l.includes("worker ready")).length >= 2, 10_000);
    const seen = new Map<string, { idx: string; ports: string; host: string; heap: string }>();
    for (let i = 0; i < 30; i += 1) {
      const r = JSON.parse((await get("/")).body);
      seen.set(String(r.pid), r);
    }
    expect(seen.size).toBe(2);
    const infos = [...seen.values()];
    expect(infos.map((x) => x.idx).sort()).toEqual(["0", "1"]);
    expect(infos[0].ports).toBe(`${BASE + 1},${BASE + 2}`);
    expect(infos[0].host).toBe("127.0.0.1");
    expect(infos[0].heap).toContain("--max-old-space-size=200");
  }, 20_000);

  it("restarts a crashed worker and keeps answering", async () => {
    await get("/crash").catch(() => undefined);
    expect(await waitFor(async () => logLines.some((l) => l.includes("worker exited, restarting")), 5000)).toBe(true);
    // the other worker keeps answering immediately; the crashed one comes back after the 0.5 s backoff
    expect((await get("/")).status).toBe(200);
    expect(
      await waitFor(async () => {
        const pids = new Set<string>();
        for (let i = 0; i < 20; i += 1) pids.add(String(JSON.parse((await get("/")).body).pid));
        return pids.size === 2;
      }, 10_000),
    ).toBe(true);
  }, 25_000);

  it.skipIf(process.platform === "win32")("stops on SIGTERM: exits 0 and the port is released", async () => {
    const exited = new Promise<number | null>((resolve) => launcher!.once("exit", (code) => resolve(code)));
    launcher!.kill("SIGTERM");
    expect(await Promise.race([exited, sleep(10_000).then(() => "timeout")])).toBe(0);
    await expect(get("/")).rejects.toBeTruthy();
  }, 15_000);
});

// ---------- micro-cache: policy parity with src/lib/edge-cache.ts, and behaviour ----------
import { createRequire } from "node:module";
import { PRIVATE_PREFIXES, PUBLIC_SOURCES, SESSION_COOKIE_NAMES, decideCache } from "@/lib/edge-cache";

const require = createRequire(import.meta.url);
const micro = require("../scripts/web-microcache.cjs") as {
  keyFor: (req: { method: string; url: string; headers: Record<string, string> }) => string | null;
  classify: (req: { method: string; url: string; headers: Record<string, string> }) => { key: string; anon: boolean } | null;
  SESSION_COOKIES: string[];
};

describe("micro-cache policy", () => {
  const req = (url: string, headers: Record<string, string> = {}, method = "GET") => ({ method, url, headers: { host: "x.test", ...headers } });

  it("uses the same cookie names as the edge policy", () => {
    expect(micro.SESSION_COOKIES.sort()).toEqual([...SESSION_COOKIE_NAMES].sort());
  });

  it("agrees with decideCache() on every public and private route, with and without cookies and flight headers", () => {
    const samples = [
      ...PUBLIC_SOURCES.map((s) => s.replace(":slug", "some-slug")),
      "/category/a/b", "/product/", "/product/x/y", "/category/x/", "/about/", "/nope",
      ...PRIVATE_PREFIXES.flatMap((p) => [p, `${p}/x`]),
    ];
    for (const path of samples) {
      for (const cookie of [undefined, "kb_session=1", "kb_cart=1; a=b", "theme=dark"]) {
        for (const flight of [undefined, "rsc", "next-router-prefetch", "authorization"]) {
          const headers: Record<string, string> = {};
          if (cookie) headers.cookie = cookie;
          if (flight) headers[flight] = "1";
          const expected = decideCache({ method: "GET", pathname: path, cookie, headerNames: flight ? [flight] : [] }) === "public";
          // STORING happens exactly when the edge policy says public ...
          expect(micro.keyFor(req(path, headers)) !== null, `store ${path} cookie=${cookie} flight=${flight}`).toBe(expected);
          // ... and a cookie holder may additionally be SERVED a stored anonymous copy of a public page (never stored from it).
          const c = micro.classify(req(path, headers));
          const cookieOnly = decideCache({ method: "GET", pathname: path, headerNames: flight ? [flight] : [] }) === "public";
          expect(c !== null, `serve ${path} cookie=${cookie} flight=${flight}`).toBe(cookieOnly);
          if (c) expect(c.anon).toBe(expected);
        }
      }
    }
    expect(micro.keyFor(req("/", {}, "POST"))).toBeNull();
    expect(micro.keyFor(req("/", {}, "HEAD"))).toBeNull();
  });

  it("keys on the listing parameters only and separates encodings and hosts", () => {
    expect(micro.keyFor(req("/category/x?sort=newest&page=2"))).not.toBeNull();
    expect(micro.keyFor(req("/category/x?utm_source=fb"))).toBeNull();
    expect(micro.keyFor(req("/category/x?" + "a=1&".repeat(80)))).toBeNull();
    expect(micro.keyFor(req("/", { "accept-encoding": "gzip" }))).not.toBe(micro.keyFor(req("/", { "accept-encoding": "br, gzip" })));
    expect(micro.keyFor(req("/", { "accept-encoding": "gzip, deflate" }))).toBe(micro.keyFor(req("/", { "accept-encoding": "deflate,gzip;q=0.8" })));
    expect(micro.keyFor(req("/", { host: "a.test" }))).not.toBe(micro.keyFor(req("/", { host: "b.test" })));
  });
});

describe("micro-cache behaviour inside a worker", () => {
  const PORT = 38720;
  let proc: ChildProcess | null = null;
  let tmp = "";
  const fetchJson = (pathname: string, headers: Record<string, string> = {}) =>
    new Promise<{ status: number; body: string; headers: http.IncomingHttpHeaders }>((resolve, reject) => {
      const r = http.get({ host: "127.0.0.1", port: PORT, path: pathname, headers, agent: false, timeout: 4000 }, (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body, headers: res.headers }));
      });
      r.on("error", reject);
    });

  beforeAll(async () => {
    tmp = mkdtempSync(path.join(os.tmpdir(), "kb-micro-"));
    // A fake "Next": renders a counter; /product/* answers public like next.config would; /account is private; one page sets a cookie.
    writeFileSync(
      path.join(tmp, "server.cjs"),
      `const http=require("http");let n=0;
http.createServer((req,res)=>{ n++;
  const url=req.url.split("?")[0];
  if(url==="/__stats"){res.setHeader("content-type","application/json");return res.end(JSON.stringify({renders:n,cache:globalThis.__kbMicroCacheStats&&globalThis.__kbMicroCacheStats()}))}
  if(url==="/__clear"){globalThis.__kbMicroCacheClear();return res.end("ok")}
  setTimeout(()=>{
    if(url==="/account"){res.setHeader("cache-control","private, no-store");return res.end("account "+n)}
    if(url==="/about"){res.setHeader("cache-control","public, s-maxage=120");res.setHeader("set-cookie","x=1");return res.end("about "+n)}
    if(url==="/product/err"){res.statusCode=500;res.setHeader("cache-control","public, s-maxage=120");return res.end("err "+n)}
    res.setHeader("cache-control","public, s-maxage=120, stale-while-revalidate=600");res.setHeader("content-type","text/html");res.end("page "+url+" render "+n+" cookie:"+(req.headers.cookie||""))
  },60)
}).listen(Number(process.env.PORT),"127.0.0.1");`,
    );
    proc = spawn(process.execPath, ["--require", path.resolve("scripts/web-microcache.cjs"), path.join(tmp, "server.cjs")], {
      env: { ...process.env, PORT: String(PORT), WEB_MICROCACHE_TTL_S: "2" },
      stdio: "ignore",
    });
    expect(await waitFor(async () => (await fetchJson("/__stats")).status === 200, 8000)).toBe(true);
  }, 15_000);
  afterAll(() => {
    proc?.kill("SIGKILL");
  });

  it("renders an anonymous public page once, serves hits from memory, coalesces concurrent misses", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => fetchJson("/product/a")));
    expect(new Set(results.map((r) => r.body)).size).toBe(1); // everybody got the one render
    const stats = JSON.parse((await fetchJson("/__stats")).body);
    expect(stats.renders - 1).toBeLessThanOrEqual(2); // 1 render for 20 concurrent requests (the stats call itself counts as 1)
    const hit = await fetchJson("/product/a");
    expect(hit.headers["x-kb-cache"]).toBe("HIT");
    expect(hit.headers["cache-control"]).toMatch(/^public/);
    expect(hit.body).toBe(results[0].body);
  });

  it("never stores or serves personal requests, private pages, cookies-setting pages or errors", async () => {
    const before = JSON.parse((await fetchJson("/__stats")).body).renders;
    await fetchJson("/product/b"); // warm the public entry
    // a cookie holder is served the stored ANONYMOUS copy, labelled private/no-store
    const a = await fetchJson("/product/b", { cookie: "kb_session=secret-1" });
    expect(a.headers["x-kb-cache"]).toBe("HIT");
    expect(a.headers["cache-control"]).toBe("private, no-store");
    expect(a.body).not.toContain("secret");
    // a cookie holder's own render (page not yet cached) is never stored: the anonymous visitor after it renders freshly
    const cookieMiss = await fetchJson("/product/d", { cookie: "kb_session=secret-2" });
    expect(cookieMiss.body).toContain("cookie:kb_session=secret-2");
    expect(cookieMiss.headers["x-kb-cache"]).toBeUndefined();
    const anonAfter = await fetchJson("/product/d");
    expect(anonAfter.headers["x-kb-cache"]).toBe("MISS");
    expect(anonAfter.body).not.toContain("secret");
    expect((await fetchJson("/product/d")).body).not.toContain("secret");
    // private route, set-cookie route, 500: every request renders
    for (const p of ["/account", "/about", "/product/err"]) {
      const x = await fetchJson(p);
      const y = await fetchJson(p);
      expect(x.body, p).not.toBe(y.body);
      expect(y.headers["x-kb-cache"], p).not.toBe("HIT");
    }
    expect(JSON.parse((await fetchJson("/__stats")).body).renders).toBeGreaterThan(before + 6);
  });

  it("serves stale while ONE background refresh runs, after the TTL and after a revalidation (__kbMicroCacheClear)", async () => {
    const one = await fetchJson("/product/c");
    expect((await fetchJson("/product/c")).headers["x-kb-cache"]).toBe("HIT");
    await fetchJson("/__clear");
    const rendersBefore = JSON.parse((await fetchJson("/__stats")).body).renders;
    const burst = await Promise.all(Array.from({ length: 10 }, () => fetchJson("/product/c")));
    expect(burst.every((r) => r.headers["x-kb-cache"] === "STALE" && r.body === one.body)).toBe(true); // nobody waits for the render
    await sleep(400);
    const fresh = await fetchJson("/product/c");
    expect(fresh.headers["x-kb-cache"]).toBe("HIT");
    expect(fresh.body).not.toBe(one.body); // the refresh replaced the copy
    expect(JSON.parse((await fetchJson("/__stats")).body).renders - rendersBefore).toBeLessThanOrEqual(3); // one refresh for 10 requests (+ stats calls)
    await sleep(2300); // past the 2 s TTL: stale again, refreshed in the background
    expect((await fetchJson("/product/c")).headers["x-kb-cache"]).toBe("STALE");
    await sleep(400);
    expect((await fetchJson("/product/c")).headers["x-kb-cache"]).toBe("HIT");
  }, 20_000);

  it("ignores a forged refresh header (only the per-process secret acts as the cache's own refresh)", async () => {
    await fetchJson("/product/e");
    const forged = await fetchJson("/product/e", { "x-kb-refresh": "guess" });
    expect(forged.headers["x-kb-cache"]).toBe("HIT");
  });
});
