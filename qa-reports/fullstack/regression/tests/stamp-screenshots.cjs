// Renames every screenshot in final-regression/screenshots to <YYYYMMDD-HHMMSS>-<original name> (modification time, so names are unique
// and sortable) and rewrites the references in the result store and logs. Baseline screenshots in qa-reports/screenshots are not touched.
const fs = require("fs"), path = require("path");
const FR = path.resolve(__dirname, ".."); const SH = path.join(FR, "screenshots"); const LOGS = path.join(FR, "logs");
const stamp = (d) => { const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
const files = fs.readdirSync(SH).filter((f) => /\.(png|jpg|jpeg|webp)$/i.test(f) && !/^\d{8}-\d{6}-/.test(f)); const map = {};
for (const f of files) { const full = path.join(SH, f); const ts = stamp(fs.statSync(full).mtime); let nn = `${ts}-${f}`; let i = 1; while (fs.existsSync(path.join(SH, nn))) nn = `${ts}-${String(i++).padStart(2, "0")}-${f}`; fs.renameSync(full, path.join(SH, nn)); map[f] = nn; }
let rewritten = 0; for (const f of fs.readdirSync(LOGS).filter((x) => /\.(json|log|md)$/.test(x))) { const p = path.join(LOGS, f); let s = fs.readFileSync(p, "utf8"); let changed = false; for (const [o, n] of Object.entries(map)) { if (s.includes("screenshots/" + o)) { s = s.split("screenshots/" + o).join("screenshots/" + n); changed = true; } } if (changed) { fs.writeFileSync(p, s); rewritten++; } }
fs.writeFileSync(path.join(FR, "screenshots-index.json"), JSON.stringify(map, null, 1)); console.log(`renamed ${files.length} screenshots; references rewritten in ${rewritten} log files; index: screenshots-index.json`);
