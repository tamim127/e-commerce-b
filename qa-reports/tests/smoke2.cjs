const { chromium } = require("playwright-core");
(async () => {
  for (const ch of ["chrome", "msedge"]) {
    try { const b = await chromium.launch({ channel: ch }); console.log(ch, "OK", b.version()); await b.close(); }
    catch (e) { console.log(ch, "FAIL", String(e.message).split("\n")[0]); }
  }
})();
