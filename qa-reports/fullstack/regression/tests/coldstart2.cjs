const { spawn, execSync } = require("child_process"); const path = require("path"); const ROOT = path.resolve(__dirname, "../../../.."); const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => { const out = [];
 for (let i = 0; i < 6; i++) { const port = 3180 + i; const srv = spawn("npx", ["next", "start", "-p", String(port)], { cwd: ROOT, shell: true, stdio: "ignore" });
  let up = false; const t0 = Date.now(); for (let k = 0; k < 60 && !up; k++) { try { const r = await fetch(`http://localhost:${port}/robots.txt`); up = r.ok; } catch {} if (!up) await sleep(250); }
  const res = {}; for (const u of ["/category/fashion", "/category/men-clothing", "/product/essence-mascara-lash-princess-1", "/category/fashion", "/product/does-not-exist-" + i, "/category/does-not-exist-" + i]) { const r = await fetch(`http://localhost:${port}${u}`, { redirect: "manual" }); res[u] = (res[u] ? res[u] + "," : "") + r.status; }
  out.push({ port, startMs: Date.now() - t0, res }); try { execSync(`taskkill /PID ${srv.pid} /T /F`, { stdio: "ignore" }); } catch {} await sleep(800); }
 for (const o of out) console.log(o.port, o.startMs + "ms", JSON.stringify(o.res));
 require("fs").writeFileSync(path.join(ROOT, "qa-reports/logs/coldstart2.json"), JSON.stringify(out, null, 1)); })();
