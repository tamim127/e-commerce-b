// Agent 09: compares the full-stack regression run (../logs/results.json) with the frozen baseline
// (qa-reports/final-regression/logs/results.json) by ORIGINAL instance id, and appends the new full-stack
// instances (Playwright + Jest result files given as arguments). Writes ../REGRESSION_COMPARISON.md and
// ../logs/comparison.json. Never modifies the baseline.
//
// Usage: node compare-results.cjs [--pw <playwright results.json>]... [--jest <jest --json output>]...
const fs = require("fs"), path = require("path");
const HERE = __dirname;
const BASE = path.resolve(HERE, "../../../final-regression/logs/results.json");
const NEW = path.resolve(HERE, "../logs/results.json");
const OUT_MD = path.resolve(HERE, "../REGRESSION_COMPARISON.md");
const OUT_JSON = path.resolve(HERE, "../logs/comparison.json");
const EXCLUDED = fs.existsSync(path.resolve(HERE, "../logs/excluded-steps.json")) ? require(path.resolve(HERE, "../logs/excluded-steps.json")) : {};

const args = process.argv.slice(2);
const files = (flag) => args.flatMap((a, i) => (args[i - 1] === flag ? [a] : []));

const base = JSON.parse(fs.readFileSync(BASE, "utf8")).instances;
const cur = fs.existsSync(NEW) ? JSON.parse(fs.readFileSync(NEW, "utf8")).instances : {};
const ids = [...new Set([...Object.keys(base), ...Object.keys(cur)])].sort();

const transitions = {};
const rows = [];
for (const id of ids) {
  const b = base[id]?.status ?? "-";
  const c = cur[id]?.status ?? "NOT_EXECUTED";
  const k = `${b} -> ${c}`;
  transitions[k] = (transitions[k] || 0) + 1;
  if (b !== c) rows.push({ id, phase: (base[id] || cur[id]).phase, from: b, to: c, actual: (cur[id]?.actual || "").slice(0, 160), evidence: cur[id]?.evidence || "-" });
}
const count = (o) => Object.values(o).reduce((a, x) => ((a[x.status] = (a[x.status] || 0) + 1), a), {});

// New full-stack instances.
const fsInstances = [];
for (const f of files("--pw")) {
  const r = JSON.parse(fs.readFileSync(f, "utf8"));
  const walk = (suite, trail) => {
    for (const s of suite.suites || []) walk(s, [...trail, s.title]);
    for (const spec of suite.specs || []) {
      for (const t of spec.tests || []) {
        const last = t.results[t.results.length - 1] || {};
        const st = t.status === "skipped" ? "NOT_TESTED" : t.status === "expected" ? "PASS" : t.status === "flaky" ? "PASS (flaky)" : "FAIL";
        const short = spec.title.split(" ")[0];
        fsInstances.push({ id: `FS-E2E-${short}-${t.projectName}`, title: spec.title, file: spec.file, project: t.projectName, status: st, error: (last.error?.message || "").replace(/\x1b\[[0-9;]*m/g, "").slice(0, 200), skipReason: (t.annotations || []).map((a) => a.description).join("; ") });
      }
    }
  };
  walk(r, []);
}
for (const f of files("--jest")) {
  const r = JSON.parse(fs.readFileSync(f, "utf8"));
  for (const tr of r.testResults) {
    for (const a of tr.assertionResults) {
      const m = a.title.match(/^(QA-[A-Z]+-\d+)/);
      const short = m ? m[1] : a.fullName.replace(/[^A-Za-z0-9]+/g, "-").slice(0, 60);
      fsInstances.push({ id: `FS-API-${short}`, title: a.fullName, file: path.relative(path.resolve(HERE, "../../../.."), tr.name), project: "jest", status: a.status === "passed" ? "PASS" : a.status === "failed" ? "FAIL" : "NOT_TESTED", error: (a.failureMessages || []).join(" ").replace(/\x1b\[[0-9;]*m/g, "").slice(0, 200) });
    }
  }
}
const fsCounts = fsInstances.reduce((a, x) => ((a[x.status] = (a[x.status] || 0) + 1), a), {});

const passToFail = rows.filter((r) => r.from === "PASS" && r.to === "FAIL");
const notExecuted = rows.filter((r) => r.to === "NOT_EXECUTED");
fs.writeFileSync(OUT_JSON, JSON.stringify({ generatedAt: new Date().toISOString(), baseline: count(base), current: count(cur), transitions, changed: rows, fullstack: fsInstances }, null, 1));

const table = (list, cols) => [`| ${cols.join(" | ")} |`, `|${cols.map(() => "---").join("|")}|`, ...list.map((r) => `| ${cols.map((c) => String(r[c] ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ")).join(" | ")} |`)].join("\n");
const md = `# Regression comparison (full-stack phase)

Generated ${new Date().toISOString()} by \`qa-reports/fullstack/regression/tests/compare-results.cjs\`.
Baseline: \`qa-reports/final-regression/logs/results.json\` (frozen, not modified). Current: \`qa-reports/fullstack/regression/logs/results.json\`
(demo-mode production build \`.next-a09\` on :3209, harness copied to \`qa-reports/fullstack/regression/tests\`).

## Totals by original instance id

| Status | Baseline | Current |
|---|---|---|
${["PASS", "FAIL", "BLOCKED", "NOT_TESTED", "N/A"].map((s) => `| ${s} | ${count(base)[s] || 0} | ${count(cur)[s] || 0} |`).join("\n")}
| NOT_EXECUTED (in baseline, not re-run) | - | ${notExecuted.length} |
| Total | ${Object.keys(base).length} | ${Object.keys(cur).length} |

Transitions: ${Object.entries(transitions).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join("; ")}.

## PASS -> FAIL regressions (${passToFail.length})

${passToFail.length ? table(passToFail, ["id", "phase", "actual", "evidence"]) : "None."}

## Other status changes (${rows.length - passToFail.length - notExecuted.length})

${table(rows.filter((r) => !(r.from === "PASS" && r.to === "FAIL") && r.to !== "NOT_EXECUTED"), ["id", "phase", "from", "to", "actual"])}

## Not executed in this run (${notExecuted.length})

Steps deliberately excluded, with reasons: ${Object.entries(EXCLUDED).map(([k, v]) => `\`${k}\` (${v})`).join("; ") || "none"}.
Instances whose producing step did not run are listed in \`logs/comparison.json\` (\`changed[].to == "NOT_EXECUTED"\`).

## New full-stack instances (${fsInstances.length})

Counts: ${Object.entries(fsCounts).map(([k, v]) => `${k} ${v}`).join(", ") || "none ingested"}. Ids: \`FS-E2E-<test id>-<project>\` (Playwright), \`FS-API-<test id>\` (Jest). Full list in \`logs/comparison.json\`.

${fsInstances.filter((x) => x.status === "FAIL").length ? "### Failing new instances\n\n" + table(fsInstances.filter((x) => x.status === "FAIL"), ["id", "title", "error"]) : ""}
`;
fs.writeFileSync(OUT_MD, md);
console.log("baseline", count(base), "current", count(cur), "PASS->FAIL", passToFail.length, "not executed", notExecuted.length, "fullstack", fsCounts);
