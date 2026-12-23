// A07: pixel diff of same-named PNGs in two folders (decoded in Chromium canvas). usage: node a07-pixdiff.cjs <dirA> <dirB> [tol=0]
const { chromium } = require("playwright-core"); const fs = require("fs"); const path = require("path");
const [A, B, tolArg] = process.argv.slice(2); const tol = +(tolArg || 0);
(async () => { const b = await chromium.launch({ channel: "chrome" }); const p = await b.newPage(); const rows = []; let worst = 0;
  for (const f of fs.readdirSync(A).filter((x) => x.endsWith(".png"))) { if (!fs.existsSync(path.join(B, f))) { rows.push([f, "missing in B"]); continue; }
    const a = fs.readFileSync(path.join(A, f)).toString("base64"), bb = fs.readFileSync(path.join(B, f)).toString("base64");
    const r = await p.evaluate(async ([a, bb, tol]) => { const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = "data:image/png;base64," + s; });
      const [ia, ib] = await Promise.all([load(a), load(bb)]); if (ia.width !== ib.width || ia.height !== ib.height) return { size: `${ia.width}x${ia.height} vs ${ib.width}x${ib.height}` };
      const g = (i) => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
      const da = g(ia), db = g(ib); let diff = 0, maxd = 0; for (let k = 0; k < da.length; k += 4) { const d = Math.max(Math.abs(da[k] - db[k]), Math.abs(da[k + 1] - db[k + 1]), Math.abs(da[k + 2] - db[k + 2])); if (d > tol) diff++; if (d > maxd) maxd = d; }
      return { px: da.length / 4, diff, maxd }; }, [a, bb, tol]);
    if (r.diff !== undefined) worst = Math.max(worst, r.diff / r.px); rows.push([f, JSON.stringify(r)]); }
  rows.forEach((r) => console.log(r.join(" "))); console.log("files", rows.length, "worst differing-pixel ratio", worst.toFixed(4)); await b.close(); })();
