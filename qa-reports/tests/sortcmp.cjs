const { chromium } = require("playwright-core");
(async () => {
  const b = await chromium.launch({ channel: "chrome" }); const p = await (await b.newContext()).newPage(); const res = {};
  for (const cat of ["/category/fashion", "/category/electronics", "/search?q=" + encodeURIComponent("ঘড়ি")]) for (const s of ["relevance", "popular", "newest", "rating"]) { const slugs = []; for (let pg = 1; pg <= 4; pg++) { await p.goto(`http://localhost:3100${cat}${cat.includes("?") ? "&" : "?"}sort=${s}&page=${pg}`, { waitUntil: "load" }); await p.waitForTimeout(250); const l = await p.evaluate(() => [...document.querySelectorAll("main article a[href^='/product/']")].map((a) => a.getAttribute("href")).filter((v, i, a) => a.indexOf(v) === i)); if (!l.length) break; slugs.push(...l); } res[cat + "|" + s] = slugs; }
  for (const cat of ["/category/fashion", "/category/electronics", "/search?q=" + encodeURIComponent("ঘড়ি")]) { const r = res[cat + "|relevance"]; console.log(cat.slice(0, 22), "items", r.length, "popular==relevance:", JSON.stringify(res[cat + "|popular"]) === JSON.stringify(r), "newest==relevance:", JSON.stringify(res[cat + "|newest"]) === JSON.stringify(r), "rating==relevance:", JSON.stringify(res[cat + "|rating"]) === JSON.stringify(r), "popular==newest:", JSON.stringify(res[cat + "|popular"]) === JSON.stringify(res[cat + "|newest"])); }
  await b.close();
})();
