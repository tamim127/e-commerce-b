const { spawn } = require("child_process"); const path = require("path"); const fs = require("fs");
const ROOT = path.resolve(__dirname, "../../../.."); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function run(label, seq, port) {
  const fd = fs.openSync(path.resolve(__dirname, `../logs/server-cold-${label}.log`), "w");
  const child = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "start", "-p", String(port)], { cwd: ROOT, stdio: ["ignore", fd, fd] });
  for (let i = 0; i < 40; i++) { try { await fetch(`http://localhost:${port}/robots.txt`); break; } catch {} await wait(300); }
  const res = [];
  for (const u of seq) { const r = await fetch(`http://localhost:${port}${u}`); const t = (await r.text()).match(/<title>([^<]*)<\/title>/)?.[1] || ""; res.push(`${u} -> ${r.status} [${t.slice(0, 22)}] cache=${r.headers.get("x-nextjs-cache")}`); }
  child.kill(); await wait(600); console.log("## " + label); res.forEach((x) => console.log("  " + x));
}
(async () => {
  await run("A-fashion-first", ["/category/fashion", "/category/electronics", "/category/fashion"], 3131);
  await run("B-electronics-first", ["/category/electronics", "/category/fashion", "/category/beauty", "/category/fashion"], 3132);
  await run("C-home-first", ["/", "/category/fashion", "/category/electronics"], 3133);
  await run("D-product-first", ["/product/essence-mascara-lash-princess-1", "/category/fashion"], 3134);
})();
