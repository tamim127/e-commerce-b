// Agent 09: deterministic suite order for order-dependence checks (FS-002).
// E2E_ORDER=alpha (default) or reverse. Usage: jest ... --testSequencer ./test/qa/order-sequencer.cjs
const Sequencer = require("@jest/test-sequencer").default;
module.exports = class OrderSequencer extends Sequencer {
  sort(tests) {
    const sorted = [...tests].sort((a, b) => a.path.localeCompare(b.path));
    return process.env.E2E_ORDER === "reverse" ? sorted.reverse() : sorted;
  }
};
