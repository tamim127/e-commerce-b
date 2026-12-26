require("./fs-retry.cjs");
// Agent 09: re-runs the original 2,781-instance regression harness (copied from qa-reports/final-regression/tests,
// paths + port rewritten, baseline folders untouched) against a DEMO-mode production build in .next-a09 on :3209.
// Every server it starts is recorded by PID and killed at the end. Progress: ../logs/fullstack-pipeline-status.json
//
// Excluded (recorded in ../logs/excluded-steps.json and in the report):
//   build-003 (npm ci --dry-run: shared node_modules must not be touched), devcheck + dev-net (target the user's
//   `next dev` on :3000, which is not ours), lighthouse/lh5 (writes into the baseline qa-reports/logs; perf is A07's),
//   fixtures/fixtures2/coldstart3 (write into the baseline qa-reports/logs and build ~25 extra .next-fx-* folders).
const { spawnSync, spawn } = require("child_process");
const fs = require("fs"), path = require("path");
const HERE = __dirname, ROOT = path.resolve(HERE, "../../../.."), LOGS = path.resolve(HERE, "../logs");
const STATUS = path.join(LOGS, "fullstack-pipeline-status.json");
const DIST = ".next-a09", PORT = 3209;
const ENV = { ...process.env, NEXT_DIST_DIR: DIST, NEXT_PUBLIC_APP_MODE: "demo", NEXT_TELEMETRY_DISABLED: "1" };
delete ENV.API_INTERNAL_URL;
const EXCLUDED = {
  "build-003": "npm ci --dry-run touches the shared install (rule 5)",
  devcheck: "targets the user's next dev on :3000 (not ours)",
  "dev-net": "targets the user's next dev on :3000 (not ours)",
  lighthouse: "writes into baseline qa-reports/logs; performance owned by A07",
  fixtures: "writes into baseline qa-reports/logs; ~25 extra builds",
  fixtures2: "same as fixtures",
  coldstart3: "writes into baseline qa-reports/logs",
};
const state = fs.existsSync(STATUS) ? JSON.parse(fs.readFileSync(STATUS, "utf8")) : {};
const save = () => fs.writeFileSync(STATUS, JSON.stringify(state, null, 1));
const kill = (pid) => spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitUp(url, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) { try { const r = await fetch(url); if (r.status < 500) return true; } catch {} await sleep(1000); }
  return false;
}

function step(name, fn) {
  if (state[name]?.done && !process.env.FORCE) { console.log("skip (done)", name); return; }
  const t0 = Date.now(); console.log("RUN", name, new Date().toISOString());
  const r = fn();
  state[name] = { done: true, exit: r.status, secs: Math.round((Date.now() - t0) / 1000), at: new Date().toISOString() }; save();
  fs.writeFileSync(path.join(LOGS, `fs-${name}.log`), `exit=${r.status}\n--- stdout ---\n${(r.stdout || "").slice(-20000)}\n--- stderr ---\n${(r.stderr || "").slice(-8000)}`);
  console.log("  ->", name, "exit", r.status);
}

(async () => {
  fs.mkdirSync(LOGS, { recursive: true });
  fs.writeFileSync(path.join(LOGS, "excluded-steps.json"), JSON.stringify(EXCLUDED, null, 1));
  const node = process.execPath, nextBin = path.join(ROOT, "node_modules/next/dist/bin/next");
  step("build-demo", () => {
    const r = spawnSync(node, [nextBin, "build"], { cwd: ROOT, env: ENV, encoding: "utf8", timeout: 1200000, maxBuffer: 1 << 28 });
    fs.writeFileSync(path.join(LOGS, "gate-build.log"), (r.stdout || "") + (r.stderr || ""));
    return r;
  });
  if (state["build-demo"].exit !== 0) {
    delete state["build-demo"]; save();
    console.error("demo build failed: see ../logs/gate-build.log (no server started)");
    fs.rmSync(path.join(ROOT, DIST), { recursive: true, force: true });
    process.exit(1);
  }
  const out = fs.openSync(path.join(LOGS, "server-web.log"), "w");
  const srv = spawn(node, [nextBin, "start", "-p", String(PORT)], { cwd: ROOT, env: ENV, stdio: ["ignore", out, out], windowsHide: true });
  fs.writeFileSync(path.join(LOGS, "a09-pids.json"), JSON.stringify({ web: srv.pid }));
  let exitCode = 0;
  try {
    if (!(await waitUp(`http://localhost:${PORT}/robots.txt`, 120000))) throw new Error("server did not start");
    if (!state["reset-store"]?.done) { for (const f of ["results.json", "run-status.json"]) fs.rmSync(path.join(LOGS, f), { force: true }); state["reset-store"] = { done: true }; save(); }
    const runAll = fs.readFileSync(path.join(HERE, "run-all.cjs"), "utf8");
    const collectors = runAll.match(/\.\.\.\[("crawl"[^\]]+)\]/)[1].match(/"([^"]+)"/g).map((s) => s.slice(1, -1));
    const phases = runAll.match(/\.\.\.\[("phase00"[^\]]+)\]/)[1].match(/"([^"]+)"/g).map((s) => s.slice(1, -1));
    const names = ["write-build-001-engines.log", "build-002", "build-006-lint", "build-007-tsc", "build-008-vitest", "build-019", "copy-logs", "curl-artifacts", "write-sitemap-paths.json", ...collectors, "api-modes-recheck", ...phases].filter((n) => !EXCLUDED[n]);
    const only = (process.env.ONLY || names.join(",")).split(",");
    const env = { ...ENV, NODE_PATH: path.resolve(HERE, "../../../tests/node_modules") };
    step("run-all", () => spawnSync(node, ["run-all.cjs", only.join(",")], { cwd: HERE, env, encoding: "utf8", timeout: 6 * 3600000, maxBuffer: 1 << 28 }));
    for (const s of ["reeval", "reeval-d", "checkout-fields", "codecheck", "scroll-matrix", "phase26-reeval"]) {
      step(s, () => spawnSync(node, [`${s}.cjs`], { cwd: HERE, env, encoding: "utf8", timeout: 3600000, maxBuffer: 1 << 28 }));
    }
  } catch (e) {
    console.error(e); exitCode = 1;
  } finally {
    kill(srv.pid);
    if (!process.env.KEEP_BUILD) fs.rmSync(path.join(ROOT, DIST), { recursive: true, force: true });
  }
  console.log("FULLSTACK PIPELINE FINISHED");
  process.exit(exitCode);
})();
