// BUG-037: controlled cold starts. Records HTTP status, timing and server log for every first request.
const { spawn, execSync } = require("child_process"); const path = require("path"); const fs = require("fs"); const ROOT = path.resolve(__dirname, "../../../..");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const results = [];
async function run(label, mode, env, port, urls, { burst = false } = {}) {
  const dist = mode === "dev" ? ".next-cold-" + port : undefined; const e = { ...process.env, ...env, ...(dist ? { NEXT_DIST_DIR: dist } : {}) };
  const srv = spawn("npx", ["next", mode === "dev" ? "dev" : "start", "-p", String(port)], { cwd: ROOT, env: e, shell: true, stdio: ["ignore", "pipe", "pipe"] }); let log = ""; srv.stdout.on("data", (d) => (log += d)); srv.stderr.on("data", (d) => (log += d));
  const t0 = Date.now(); let up = false; for (let k = 0; k < 120 && !up; k++) { try { const r = await fetch(`http://localhost:${port}/robots.txt`, { signal: AbortSignal.timeout(3000) }); up = r.status === 200 || r.status === 404; } catch {} if (!up) await sleep(500); }
  const row = { label, mode, startMs: Date.now() - t0, requests: [] };
  const hit = async (u) => { const t = Date.now(); try { const r = await fetch(`http://localhost:${port}${u}`, { redirect: "manual", signal: AbortSignal.timeout(120000) }); const body = await r.text(); return { u, status: r.status, ms: Date.now() - t, bytes: body.length, notFoundUi: /এই পাতাটি পাওয়া যায়নি|404/.test(body.slice(0, 5000)) && r.status === 200 }; } catch (err) { return { u, status: "ERR", ms: Date.now() - t, err: String(err.message).slice(0, 60) }; } };
  if (burst) row.requests = await Promise.all(urls.map(hit)); else for (const u of urls) row.requests.push(await hit(u));
  row.serverErrors = (log.match(/(?:⨯|Error|error)[^\n]{0,140}/g) || []).filter((l) => !/DEP0190|trace-dep/.test(l)).slice(0, 4);
  try { execSync(`taskkill /PID ${srv.pid} /T /F`, { stdio: "ignore" }); } catch {} await sleep(1500); if (dist) try { fs.rmSync(path.join(ROOT, dist), { recursive: true, force: true }); } catch {}
  results.push(row); console.log(label.padEnd(26), "start", row.startMs + "ms", row.requests.map((r) => `${r.u.replace("/category/", "c:").replace("/product/", "p:").slice(0, 22)}=${r.status}/${r.ms}ms${r.notFoundUi ? "(soft404!)" : ""}`).join("  "), row.serverErrors.length ? "| LOG: " + row.serverErrors.join(" ; ").slice(0, 160) : ""); }
(async () => {
  const U = ["/category/fashion", "/category/men-clothing", "/category/beauty", "/product/essence-mascara-lash-princess-1", "/product/iphone-x-124", "/category/fashion", "/category/does-not-exist", "/product/does-not-exist"];
  let port = 3200;
  for (let i = 0; i < 4; i++) await run(`prod cold sequential #${i + 1}`, "start", {}, port++, U);
  for (let i = 0; i < 3; i++) await run(`prod cold burst #${i + 1}`, "start", {}, port++, U, { burst: true });
  for (let i = 0; i < 2; i++) await run(`prod feed DOWN #${i + 1}`, "start", { DEMO_FEED_URL: "http://127.0.0.1:9" }, port++, U);
  for (let i = 0; i < 2; i++) await run(`prod prod-mode no API #${i + 1}`, "start", { NEXT_PUBLIC_APP_MODE: "production" }, port++, ["/category/fashion", "/product/anything", "/", "/category/does-not-exist"]);
  for (let i = 0; i < 2; i++) await run(`dev cold #${i + 1}`, "dev", {}, port++, ["/category/fashion", "/category/men-clothing", "/product/essence-mascara-lash-princess-1", "/category/fashion"]);
  fs.writeFileSync(path.join(ROOT, "qa-reports/logs/coldstart3.json"), JSON.stringify(results, null, 1));
  const bad = results.flatMap((r) => r.requests.filter((q) => q.u === "/category/fashion" && q.status !== 200)); console.log(`\n/category/fashion non-200 responses: ${bad.length} of ${results.reduce((n, r) => n + r.requests.filter((q) => q.u === "/category/fashion").length, 0)}`);
})();
