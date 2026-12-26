// QA harness: persistent result store + report generation. QA-only; not application code.
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
const STORE = path.join(ROOT, "logs", "results.json");
const CHECKLIST = path.resolve(ROOT, "..", "..", "..", "FRONTEND_PRODUCTION_QA.md");

function parseCatalog() {
  const lines = fs.readFileSync(CHECKLIST, "utf8").split(/\r?\n/);
  let phase = "00", phaseName = "";
  const cat = {};
  for (const l of lines) {
    const ph = l.match(/^# PHASE (\d\d) — (.+)/);
    if (ph) { phase = ph[1]; phaseName = ph[2]; continue; }
    const it = l.match(/^- \[ \] ([A-Z0-9]+-\d{3}) (.+)$/);
    if (it) cat[it[1]] = { id: it[1], phase, phaseName, title: it[2].replace(/\.$/, "") };
  }
  return cat;
}

function load() {
  if (fs.existsSync(STORE)) return JSON.parse(fs.readFileSync(STORE, "utf8"));
  const catalog = parseCatalog();
  return { startedAt: new Date().toISOString(), catalog, instances: {}, bugs: {}, notes: {} };
}
function save(db) { fs.writeFileSync(STORE, JSON.stringify(db, null, 1)); }

const STATUSES = ["PENDING", "IN_PROGRESS", "PASS", "FAIL", "BLOCKED", "NOT_TESTED", "N/A"];

/** Record one identifiable test instance. */
function rec(r) {
  const db = load();
  if (!STATUSES.includes(r.status)) throw new Error("bad status " + r.status);
  if ((r.status === "N/A" || r.status === "BLOCKED" || r.status === "NOT_TESTED") && !r.actual) throw new Error("reason required: " + r.instance);
  const base = r.base || r.instance.split("-").slice(0, 2).join("-");
  const prev = db.instances[r.instance];
  db.instances[r.instance] = {
    instance: r.instance, base, phase: (db.catalog[base] || {}).phase || r.phase || "??",
    page: r.page || "-", browser: r.browser || "-", viewport: r.viewport || "-",
    environment: r.environment || "Local production build (next start, http://localhost:3209)",
    preconditions: r.preconditions || "-", steps: r.steps || "-", expected: r.expected || "-",
    actual: r.actual || "-", status: r.status, evidence: r.evidence || "-", bug: r.bug || "-",
    timestamp: new Date().toISOString(),
    history: [...(prev ? prev.history || [] : []), ...(prev && prev.status !== r.status ? [{ status: prev.status, at: prev.timestamp }] : [])],
  };
  save(db);
}
function bug(b) { const db = load(); db.bugs[b.id] = { ...db.bugs[b.id], ...b, retest: b.retest || "PENDING" }; save(db); }
function note(k, v) { const db = load(); db.notes[k] = v; save(db); }

function summary(db = load()) {
  const byBase = {};
  for (const i of Object.values(db.instances)) (byBase[i.base] ||= []).push(i);
  const counts = { PASS: 0, FAIL: 0, BLOCKED: 0, NOT_TESTED: 0, "N/A": 0, PENDING: 0, IN_PROGRESS: 0 };
  for (const i of Object.values(db.instances)) counts[i.status]++;
  const baseIds = Object.keys(db.catalog);
  const baseStatus = {};
  for (const b of baseIds) {
    const arr = byBase[b] || [];
    if (!arr.length) baseStatus[b] = "PENDING";
    else if (arr.some((x) => x.status === "FAIL")) baseStatus[b] = "FAIL";
    else if (arr.some((x) => x.status === "PASS")) baseStatus[b] = arr.some((x) => x.status === "BLOCKED" || x.status === "NOT_TESTED") ? "PASS(partial)" : "PASS";
    else if (arr.every((x) => x.status === "N/A")) baseStatus[b] = "N/A";
    else if (arr.some((x) => x.status === "BLOCKED")) baseStatus[b] = "BLOCKED";
    else baseStatus[b] = "NOT_TESTED";
  }
  return { counts, baseStatus, baseIds, instances: Object.keys(db.instances).length };
}

function writeProgress(current = "") {
  const db = load(); const s = summary(db);
  const bs = Object.values(s.baseStatus);
  const pend = bs.filter((x) => x === "PENDING").length;
  const lines = Object.values(db.instances).sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const last = lines[lines.length - 1];
  const md = `# QA PROGRESS

Updated: ${new Date().toISOString()}
Current phase/step: ${current || (last ? "Phase " + last.phase : "-")}
Last recorded test instance: ${last ? last.instance : "-"}
Environment: Local production build, \`next start -p 3209\`

## Instance counts (every executed test instance)
| Status | Count |
|---|---:|
${Object.entries(s.counts).map(([k, v]) => `| ${k} | ${v} |`).join("\n")}
| **Total instances** | ${s.instances} |

## Checklist items (base IDs, ${s.baseIds.length} total)
- Still PENDING (no instance recorded): ${pend}
- With a FAIL instance: ${bs.filter((x) => x === "FAIL").length}
- PASS (all executed instances): ${bs.filter((x) => x === "PASS").length}
- PASS with some blocked/not-tested variants: ${bs.filter((x) => x === "PASS(partial)").length}
- BLOCKED: ${bs.filter((x) => x === "BLOCKED").length}
- NOT_TESTED: ${bs.filter((x) => x === "NOT_TESTED").length}
- N/A: ${bs.filter((x) => x === "N/A").length}

## Open bugs
${Object.values(db.bugs).map((b) => `- ${b.id} [${b.priority}] ${b.title}`).join("\n") || "none recorded yet"}

## How to resume
\`cd qa-reports/tests\`; start the app with \`cd ../.. && npm run build && npx next start -p 3209\`; results are in \`qa-reports/logs/results.json\`; phase scripts are \`qa-reports/tests/phaseNN.cjs\`.
`;
  fs.writeFileSync(path.join(ROOT, "QA_PROGRESS.md"), md);
}

function writeTestResults() {
  const db = load();
  const rows = Object.values(db.instances).sort((a, b) => a.instance.localeCompare(b.instance));
  const md = `# TEST RESULTS

Generated: ${new Date().toISOString()}. One row per test instance. Full detail per instance is in \`logs/results.json\`.

| Instance | Phase | Page | Browser | Viewport | Status | Actual (short) | Evidence | Bug |
|---|---|---|---|---|---|---|---|---|
${rows.map((r) => `| ${r.instance} | ${r.phase} | ${r.page} | ${r.browser} | ${r.viewport} | ${r.status} | ${String(r.actual).replace(/\|/g, "\\|").replace(/\n/g, " ").slice(0, 160)} | ${r.evidence} | ${r.bug} |`).join("\n")}
`;
  fs.writeFileSync(path.join(ROOT, "TEST_RESULTS.md"), md);
}

module.exports = { rec, bug, note, load, save, summary, writeProgress, writeTestResults, ROOT, parseCatalog };
