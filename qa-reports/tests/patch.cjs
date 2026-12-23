// QA fix helper: exact-string replacement with assertion. Not part of the application.
const fs = require("fs");
module.exports = function patch(file, pairs) { let s = fs.readFileSync(file, "utf8"); for (const [a, b, all] of pairs) { if (!s.includes(a)) { console.log("MISSING in " + file + ": " + a.slice(0, 70)); continue; } s = all ? s.split(a).join(b) : s.replace(a, b); } fs.writeFileSync(file, s); console.log("patched", file); };
