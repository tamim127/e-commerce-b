require("./fs-retry.cjs");
// Full-protocol rerun driver. Runs the baseline collector scripts, then the phase assertion scripts,
// all inside final-regression/ so the baseline evidence in qa-reports/ is never touched.
const { spawnSync } = require("child_process"); const fs = require("fs"); const path = require("path");
const HERE = __dirname; const ROOT = path.resolve(HERE, "..", "..", "..", ".."); const LOGS = path.resolve(HERE, "..", "logs");
const NODE_PATH = path.resolve(HERE, "..", "..", "..", "tests", "node_modules");
const only = process.argv[2] ? new Set(process.argv[2].split(",")) : null; const status = path.join(LOGS, "run-status.json");
const state = fs.existsSync(status) ? JSON.parse(fs.readFileSync(status, "utf8")) : {};
const sh = (cmd, name, cwd = ROOT, timeout = 900000) => ({ name, run: () => spawnSync(cmd, { shell: "C:/Program Files/Git/bin/bash.exe", cwd, encoding: "utf8", timeout, maxBuffer: 1 << 28 }) });
const node = (script, name = script.replace(/\.(cjs|mjs)$/, ""), timeout = 1500000) => ({ name, run: () => spawnSync(process.execPath, script.split(" "), { cwd: HERE, encoding: "utf8", timeout, maxBuffer: 1 << 28, env: { ...process.env, NODE_PATH } }) });
const wr = (f, fn) => ({ name: "write-" + f, run: () => { try { fs.writeFileSync(path.join(LOGS, f), fn()); return { status: 0, stdout: "ok", stderr: "" }; } catch (e) { return { status: 1, stdout: "", stderr: String(e) }; } } });
const STEPS = [
  // 1. command-style evidence (formerly produced by hand-run commands)
  wr("build-001-engines.log", () => "next engines: " + JSON.stringify(require(path.join(ROOT, "node_modules/next/package.json")).engines)),
  sh("npm ls --depth=0 > qa-reports/fullstack/regression/logs/build-002-npm-ls.log 2>&1", "build-002"),
  sh("npm ci --dry-run > qa-reports/fullstack/regression/logs/build-003-npm-ci-dry.log 2>&1", "build-003"),
  sh("npx eslint > qa-reports/fullstack/regression/logs/build-006-lint-app-only.log 2>&1; npx eslint > qa-reports/fullstack/regression/logs/build-006-lint.log 2>&1; npx eslint > qa-reports/fullstack/regression/logs/reg-lint.log 2>&1", "build-006-lint"),
  sh("npx tsc --noEmit > qa-reports/fullstack/regression/logs/build-007-tsc.log 2>&1; npx tsc --noEmit > qa-reports/fullstack/regression/logs/reg-tsc.log 2>&1", "build-007-tsc"),
  sh("npx vitest run > qa-reports/fullstack/regression/logs/build-008-vitest.log 2>&1; cp qa-reports/fullstack/regression/logs/build-008-vitest.log qa-reports/fullstack/regression/logs/reg-vitest.log", "build-008-vitest"),
  sh("npm ls --all > qa-reports/fullstack/regression/logs/build-019-npm-ls-full.log 2>&1", "build-019"),
  sh("cp qa-reports/fullstack/regression/logs/gate-build.log qa-reports/fullstack/regression/logs/build-011-build.log; cp qa-reports/fullstack/regression/logs/server-web.log qa-reports/fullstack/regression/logs/server-3100.log; cp qa-reports/logs/crawl-initial.json qa-reports/fullstack/regression/logs/crawl-initial.json", "copy-logs"),
  sh("curl -s http://localhost:3209/product/essence-mascara-lash-princess-1 -o qa-reports/fullstack/regression/logs/product.html; curl -s http://localhost:3209/ -o qa-reports/fullstack/regression/logs/home.html; curl -s http://localhost:3209/sitemap.xml -o qa-reports/fullstack/regression/logs/sitemap.xml; curl -s -o /dev/null -w http%{http_code} http://localhost:3209/ > qa-reports/fullstack/regression/logs/qa-mode.txt", "curl-artifacts"),
  wr("sitemap-paths.json", () => JSON.stringify([...fs.readFileSync(path.join(LOGS, "sitemap.xml"), "utf8").matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/^https?:\/\/[^/]+/, "")))),
  // 2. collectors
  ...["crawl", "devcheck", "ui-metrics", "ui-metrics2", "ui-extra", "resp-sweep", "resp-interact", "nav", "nav2", "nav3", "func-a", "func-b", "func-c", "func-d", "func-e", "forms", "forms-b", "forms-c", "forms-d", "forms-e", "state2", "api-modes", "api-http", "api-net", "edge-a", "edge-b", "edge-c", "a11y", "a11y2", "oos", "journey", "dev-net", "lang", "variants-scan", "inventory", "sec-browser", "seo30", "perf-browser", "xbrowser", "xb2"].map((s) => node(s + ".cjs")),
  node("api-modes.cjs recheck", "api-modes-recheck"),
  { name: "lighthouse", run: () => spawnSync(process.execPath, [path.resolve(HERE, "..", "..", "..", "tests", "lh.mjs")], { cwd: path.resolve(HERE, "..", "..", "..", "tests"), encoding: "utf8", timeout: 2400000, maxBuffer: 1 << 28, env: { ...process.env } }) },
  // 3. phase assertion scripts
  ...["phase00", "phase01", "phase02", "phase03", "phase04", "phase05", "phase06", "phase07", "phase08", "phase09", "phase10", "phase11", "phase12", "phase13", "phase14_16", "phase17_23", "phase22_23", "phase25"].map((s) => node(s + ".cjs", s, 600000)),
];
(async () => {
  for (const step of STEPS) {
    if (only && !only.has(step.name)) continue; if (!only && state[step.name]?.done) { console.log("skip (done)", step.name); continue; }
    const t0 = Date.now(); console.log("RUN", step.name); const r = step.run(); const secs = Math.round((Date.now() - t0) / 1000);
    fs.writeFileSync(path.join(LOGS, "run-" + step.name + ".log"), `exit=${r.status} signal=${r.signal || ""}\n--- stdout ---\n${r.stdout || ""}\n--- stderr ---\n${r.stderr || ""}`);
    state[step.name] = { done: true, exit: r.status, secs, at: new Date().toISOString() }; fs.writeFileSync(status, JSON.stringify(state, null, 1)); console.log("  ->", step.name, "exit", r.status, secs + "s");
  }
  console.log("ALL STEPS FINISHED");
})();
