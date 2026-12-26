// A07: side-by-side magnified comparison A | B | diff (red) for one PNG name. usage: node a07-sbs.cjs <dirA> <dirB> <name> <out.png> [zoom=8]
const { chromium } = require("playwright-core"); const fs = require("fs"); const path = require("path");
const [A, B, name, out, z] = process.argv.slice(2); const zoom = +(z || 8);
(async () => { const b = await chromium.launch({ channel: "chrome" }); const p = await b.newPage();
  const url = await p.evaluate(async ([a, bb, zoom]) => { const load = (s) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = "data:image/png;base64," + s; });
    const [ia, ib] = await Promise.all([load(a), load(bb)]); const w = ia.width, h = ia.height; const c = document.createElement("canvas"); c.width = w * zoom * 3 + 20; c.height = h * zoom; const x = c.getContext("2d"); x.imageSmoothingEnabled = false;
    x.fillStyle = "#888"; x.fillRect(0, 0, c.width, c.height); x.drawImage(ia, 0, 0, w * zoom, h * zoom); x.drawImage(ib, w * zoom + 10, 0, w * zoom, h * zoom);
    const g = (i) => { const k = document.createElement("canvas"); k.width = w; k.height = h; const y = k.getContext("2d"); y.drawImage(i, 0, 0); return y.getImageData(0, 0, w, h).data; }; const da = g(ia), db = g(ib);
    for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) { const k = (yy * w + xx) * 4; const d = Math.max(Math.abs(da[k] - db[k]), Math.abs(da[k + 1] - db[k + 1]), Math.abs(da[k + 2] - db[k + 2])); x.fillStyle = d > 4 ? `rgb(255,${255 - Math.min(255, d * 2)},${255 - Math.min(255, d * 2)})` : "#fff"; x.fillRect(2 * w * zoom + 20 + xx * zoom, yy * zoom, zoom, zoom); }
    return c.toDataURL("image/png"); }, [fs.readFileSync(path.join(A, name)).toString("base64"), fs.readFileSync(path.join(B, name)).toString("base64"), zoom]);
  fs.writeFileSync(out, Buffer.from(url.split(",")[1], "base64")); await b.close(); })();
