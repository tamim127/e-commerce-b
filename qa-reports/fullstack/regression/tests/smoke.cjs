const { chromium, firefox, webkit } = require("playwright-core");
(async () => {
  for (const [n, t] of [["chromium", chromium], ["firefox", firefox], ["webkit", webkit]]) {
    try { const b = await t.launch(); const v = b.version(); await b.close(); console.log(n, "OK", v); }
    catch (e) { console.log(n, "FAIL", String(e.message).split("\n")[0]); }
  }
})();
