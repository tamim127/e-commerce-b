const pw = require("playwright-core"); const B = "http://localhost:3100";
(async () => { const br = await pw.webkit.launch(); const ctx = await br.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push("PAGEERR " + String(e).slice(0, 120))); p.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text().slice(0, 120)); });
 await p.goto(B + "/", { waitUntil: "load" }); await p.waitForTimeout(2500);
 await p.goto(B + "/category/fashion", { waitUntil: "load" }); await p.waitForTimeout(2500);
 const info = await p.evaluate(() => { const s = document.querySelector("select"); const w = document.querySelector("main article button[aria-label*='উইশলিস্ট']"); return { select: !!s, selProps: s && Object.keys(s).filter((k) => k.startsWith("__react")), wl: !!w, wlProps: w && Object.keys(w).filter((k) => k.startsWith("__react")), selects: document.querySelectorAll("select").length }; });
 console.log(JSON.stringify(info)); await p.selectOption("select", "price-asc"); await p.waitForTimeout(1500); console.log("after sort:", p.url()); 
 const wl = p.locator("main article button[aria-label*='উইশলিস্ট']").first(); await wl.click({ timeout: 8000 }).then(() => console.log("wishlist click ok")).catch((e) => console.log("wishlist click FAIL", String(e.message).split("\n").slice(0, 6).join(" | ")));
 console.log(errs.slice(0, 5)); await br.close(); })();
