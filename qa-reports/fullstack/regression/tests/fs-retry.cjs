// Agent 09: retries fs.writeFileSync on transient Windows lock errors (UNKNOWN/EBUSY/EPERM), seen when another
// process (indexer/AV) holds a log file open for a moment. Required at the top of the pipeline drivers.
const fs = require("fs");
const orig = fs.writeFileSync;
fs.writeFileSync = function (...args) {
  for (let i = 0; ; i++) {
    try { return orig.apply(fs, args); } catch (e) {
      if (i >= 20 || !["UNKNOWN", "EBUSY", "EPERM", "EACCES"].includes(e.code)) throw e;
      const t = Date.now() + 250; while (Date.now() < t) {} // short synchronous back-off
    }
  }
};
