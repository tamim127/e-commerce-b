const { spawn } = require("child_process"); const path = require("path"); const fs = require("fs");
const ROOT = path.resolve(__dirname, "../../../.."); const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const MF = path.resolve(__dirname, "../logs/qa-mode.txt"); const out = {};
(async () => {
  fs.writeFileSync(MF, "http400"); const fd = fs.openSync(path.resolve(__dirname, "../logs/server-http.log"), "w");
  const child = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", "3161"], { cwd: ROOT, env: { ...process.env, QA_MODE_FILE: MF, NODE_OPTIONS: `--require "${path.resolve(__dirname, "fetch-patch2.cjs").replace(/\\/g, "/")}"` }, stdio: ["ignore", fd, fd] });
  for (let i = 0; i < 40; i++) { try { await fetch("http://localhost:3161/robots.txt"); break; } catch {} await wait(300); }
  let n = 0; for (const code of [400, 401, 403, 404, 409, 422, 429, 500, 503, 204, 201, 200]) { fs.writeFileSync(MF, "http" + code); n++; const t0 = Date.now(); const r = await fetch(`http://localhost:3161/search?q=qa${code}x${n}`); const html = await r.text(); out[code] = { status: r.status, ms: Date.now() - t0, h1: html.match(/<h1[^>]*>([^<]*)</)?.[1]?.slice(0, 30), cards: (html.match(/<article/g) || []).length, err: /Application error|Internal Server Error/.test(html) }; }
  child.kill(); const log = fs.readFileSync(path.resolve(__dirname, "../logs/server-http.log"), "utf8").split("\n").filter((l) => /Error|rror:/.test(l)).slice(0, 14).map((l) => l.slice(0, 110)); out.log = log; console.log(JSON.stringify(out, null, 1)); fs.writeFileSync(path.resolve(__dirname, "../logs/api-http.json"), JSON.stringify(out, null, 1));
})();
