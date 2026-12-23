// Runs the whole final regression on a fresh build, unattended. Progress: logs/pipeline-status.json
const { spawnSync, spawn, execSync } = require("child_process"); const fs = require("fs"), path = require("path");
const HERE = __dirname; const ROOT = path.resolve(HERE, "../../.."); const LOGS = path.resolve(HERE, "../logs"); const NODE_PATH = path.resolve(HERE, "../../tests/node_modules"); const BASH = "C:/Program Files/Git/bin/bash.exe";
const STATUS = path.join(LOGS, process.env.PIPE_STATUS || "pipeline-status.json"); const SKIP = new Set((process.env.PIPE_SKIP || "").split(",").filter(Boolean)); const state = fs.existsSync(STATUS) ? JSON.parse(fs.readFileSync(STATUS, "utf8")) : {}; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (name, cmd, cwd = ROOT, timeout = 1800000) => ({ name, run: () => spawnSync(cmd, { shell: BASH, cwd, encoding: "utf8", timeout, maxBuffer: 1 << 28 }) });
const nodeStep = (name, script, args = [], timeout = 3000000) => ({ name, run: () => spawnSync(process.execPath, [script, ...args], { cwd: HERE, encoding: "utf8", timeout, maxBuffer: 1 << 28, env: { ...process.env, NODE_PATH } }) });
const killServer = () => { try { execSync(`powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -match 'start -p 3100' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }"`, { stdio: "ignore" }); } catch {} };
const STEPS = [
  sh("gate-tsc", "npx tsc --noEmit > qa-reports/final-regression/logs/gate-tsc.log 2>&1"),
  sh("gate-eslint", "npx eslint > qa-reports/final-regression/logs/gate-eslint.log 2>&1"),
  sh("gate-vitest-1", "npx vitest run > qa-reports/final-regression/logs/gate-vitest-1.log 2>&1"),
  sh("gate-vitest-2", "npx vitest run > qa-reports/final-regression/logs/gate-vitest-2.log 2>&1"),
  sh("gate-vitest-3", "npx vitest run > qa-reports/final-regression/logs/gate-vitest-3.log 2>&1"),
  { name: "build-main", run: () => { killServer(); const r = spawnSync("npm run build > qa-reports/final-regression/logs/gate-build.log 2>&1", { shell: BASH, cwd: ROOT, encoding: "utf8", timeout: 900000 }); const srv = spawn("npx", ["next", "start", "-p", "3100"], { cwd: ROOT, shell: true, stdio: "ignore", detached: true }); srv.unref(); return r; } },
  { name: "wait-server", run: () => { for (let i = 0; i < 40; i++) { try { execSync("curl -s -o /dev/null http://localhost:3100/robots.txt", { stdio: "ignore" }); return { status: 0, stdout: "up", stderr: "" }; } catch { execSync("ping -n 2 127.0.0.1 > nul", { stdio: "ignore" }); } } return { status: 1, stdout: "", stderr: "server did not start" }; } },
  { name: "reset-store", run: () => { for (const f of ["results.json", "run-status.json"]) { try { fs.rmSync(path.join(LOGS, f)); } catch {} } return { status: 0, stdout: "store reset", stderr: "" }; } },
  nodeStep("run-all", "run-all.cjs"),
  nodeStep("run-all-retry", "run-all.cjs", ["forms-e,api-modes-recheck"]),
  nodeStep("fixtures", "fixtures.cjs"), sh("copy-fixtures", "cp qa-reports/logs/fixtures.json qa-reports/final-regression/logs/fixtures.json"), nodeStep("fixtures2", "fixtures2.cjs"),
  nodeStep("reeval", "reeval.cjs"), nodeStep("reeval-d", "reeval-d.cjs"), nodeStep("checkout-fields", "checkout-fields.cjs"), nodeStep("codecheck", "codecheck.cjs"),
  nodeStep("scroll-matrix", "scroll-matrix.cjs"), nodeStep("coldstart3", "coldstart3.cjs"), sh("copy-coldstart", "cp qa-reports/logs/coldstart3.json qa-reports/final-regression/logs/coldstart3.json"),
  nodeStep("reeval-b", "reeval-b.cjs"), nodeStep("reeval-c", "reeval-c.cjs"),
  { name: "lh5-mobile", run: () => spawnSync(process.execPath, [path.resolve(HERE, "../../tests/lh5.mjs")], { cwd: path.resolve(HERE, "../../tests"), encoding: "utf8", timeout: 3000000, maxBuffer: 1 << 28, env: { ...process.env, FORMS: "mobile", PAGES: "HOME:/,CATEGORY:/category/fashion,PRODUCT:/product/essence-mascara-lash-princess-1", N: "5", OUT: path.join(LOGS, "perf-final-mobile.json") } }) },
  { name: "lh5-desktop", run: () => spawnSync(process.execPath, [path.resolve(HERE, "../../tests/lh5.mjs")], { cwd: path.resolve(HERE, "../../tests"), encoding: "utf8", timeout: 3000000, maxBuffer: 1 << 28, env: { ...process.env, FORMS: "desktop", PAGES: "HOME:/,CATEGORY:/category/fashion,PRODUCT:/product/essence-mascara-lash-princess-1", N: "5", OUT: path.join(LOGS, "perf-final-desktop.json") } }) },
];
(async () => { for (const step of STEPS) { if (SKIP.has(step.name)) { console.log("skip (configured)", step.name); continue; } if (state[step.name]?.done) { console.log("skip", step.name); continue; } const t0 = Date.now(); console.log("RUN", step.name, new Date().toISOString()); const r = step.run(); const secs = Math.round((Date.now() - t0) / 1000); fs.writeFileSync(path.join(LOGS, "pipe-" + step.name + ".log"), `exit=${r.status}\n--- stdout ---\n${(r.stdout || "").slice(-20000)}\n--- stderr ---\n${(r.stderr || "").slice(-8000)}`); state[step.name] = { done: true, exit: r.status, secs, at: new Date().toISOString() }; fs.writeFileSync(STATUS, JSON.stringify(state, null, 1)); console.log("  ->", step.name, "exit", r.status, secs + "s"); } console.log("PIPELINE FINISHED"); })();
