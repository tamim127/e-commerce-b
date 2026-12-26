// Agent 09 QA contract suite: `npx jest -c test/qa/jest-qa.config.cjs` (from backend/), with QA_API_URL set
// or Agent 01's backend/test/helpers createTestApp(). Runs in band (shared server state).
const base = require("../jest-e2e.config.cjs");

module.exports = {
  ...base,
  rootDir: "../..",
  testRegex: "test/qa/.*\\.e2e-spec\\.ts$",
  testTimeout: 600000,
  maxWorkers: 1,
};
