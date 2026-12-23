// FORM-0xx-CHECKOUT: field-level battery on the checkout form (previously "not executed individually").
const { chromium } = require("playwright-core"); const fs = require("fs"), path = require("path");
const BASE = process.env.BASE || "http://localhost:3100"; const OUT = path.resolve(__dirname, "../logs/checkout-fields.json"); const R = {};
const VALID = { email: "qa.user@example.test", fullName: "QA User", phone: "01712345678", addressLine: "House 12, Road 5, Dhanmondi" };
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  const fresh = async () => { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); await p.goto(BASE + "/product/essence-mascara-lash-princess-1", { waitUntil: "load" }); await p.waitForTimeout(500); await p.locator("button:visible:has-text('কার্টে যোগ করুন')").first().click(); await p.waitForTimeout(300); await p.goto(BASE + "/checkout", { waitUntil: "load" }); await p.waitForTimeout(900); return { ctx, p }; };
  const fillAll = async (p, over = {}) => { for (const [k, v] of Object.entries({ ...VALID, ...over })) await p.fill("#" + k, v); for (const id of ["division", "district", "upazila"]) { await p.selectOption("#" + id, { index: 1 }); await p.waitForTimeout(120); } };
  const submit = async (p) => { await p.locator("[data-testid=place-order]").click(); await p.waitForTimeout(1600); return { url: p.url().replace(BASE, ""), errors: (await p.locator("main [role=alert]:visible, main [id$='-error']:visible").allInnerTexts()).map((s) => s.trim()).filter(Boolean) }; };
  const run = async (name, over, after) => { const { ctx, p } = await fresh(); const errs = []; p.on("pageerror", (e) => errs.push(String(e).slice(0, 80))); await p.evaluate(() => (window.__xss = 0)); await fillAll(p, over); const r = await submit(p); r.accepted = r.url.includes("/checkout/success"); if (after) r.extra = await after(p); r.pageerrors = errs; R[name] = r; await ctx.close(); };
  await run("valid", {});
  await run("name-1char", { fullName: "A" }); await run("name-80", { fullName: "A".repeat(80) }); await run("name-81", { fullName: "A".repeat(81) });
  await run("name-ws", { fullName: "      " }); await run("address-ws", { addressLine: "        " });
  await run("email-padded", { email: "  qa.user@example.test  " }); await run("name-padded", { fullName: "  QA User  " });
  await run("special-html", { fullName: "<script>window.__xss=1</script> O'Brien & \"Q\"", addressLine: "<img src=x onerror=window.__xss=1> 12/B, Road #5" }, async (p) => ({ xss: await p.evaluate(() => window.__xss), body: (await p.locator("main:visible").first().innerText()).includes("<script>") }));
  await run("bengali", { fullName: "রহিম উদ্দিন", addressLine: "বাড়ি ১২, রোড ৫, ধানমন্ডি" }); await run("emoji", { fullName: "QA 😀 User", addressLine: "House 12 🏠" });
  await run("address-5000", { addressLine: "ক".repeat(5000) });
  await run("phone-intl", { phone: "+8801712345678" }); await run("phone-bn-digits", { phone: "০১৭১২৩৪৫৬৭৮" }); await run("phone-bad", { phone: "123" });
  // live error clearing
  { const { ctx, p } = await fresh(); await p.locator("[data-testid=place-order]").click(); await p.waitForTimeout(600); const empty = (await p.locator("main [id$='-error']:visible").count()); await p.fill("#email", "qa.user@example.test"); await p.fill("#fullName", "QA User"); await p.locator("#email").blur(); await p.waitForTimeout(400); const afterFix = await p.locator("#email-error").count(); await p.fill("#email", "not-an-email"); await p.locator("#email").blur(); await p.waitForTimeout(400); R.errorLive = { emptyErrors: empty, afterFixEmailError: afterFix, afterBadAgain: await p.locator("#email-error").count() }; await ctx.close(); }
  // autocomplete tokens and aria wiring
  { const { ctx, p } = await fresh(); R.attrs = await p.evaluate(() => ["email", "fullName", "phone", "addressLine"].map((id) => { const e = document.getElementById(id); return { id, ac: e?.getAttribute("autocomplete"), required: e?.getAttribute("aria-required") }; })); await ctx.close(); }
  // offline order
  { const { ctx, p } = await fresh(); await fillAll(p); await ctx.setOffline(true); await p.waitForTimeout(500); R.offline = { banner: await p.locator("[role=status]:has-text('অফলাইনে')").count(), submit: await submit(p) }; await ctx.close(); }
  // Enter key in last field submits (profile + checkout)
  { const { ctx, p } = await fresh(); await fillAll(p); await p.locator("#addressLine").press("Enter"); await p.waitForTimeout(1600); R.enterCheckout = p.url().includes("/checkout/success"); await ctx.close(); }
  { const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); await p.goto(BASE + "/login", { waitUntil: "load" }); await p.fill("#email", "qa.user@example.test"); await p.fill("#password", "Passw0rd!x"); await p.locator("main form button[type=submit]").click(); await p.waitForURL("**/account"); await p.goto(BASE + "/account/profile", { waitUntil: "load" }); await p.waitForTimeout(700); await p.fill("#fullName", "QA Enter Test"); await p.fill("#phone", "01712345678"); await p.locator("#phone").press("Enter"); await p.waitForTimeout(1200); R.enterProfile = { toast: (await p.locator("[data-sonner-toast]").allInnerTexts()).join("|").slice(0, 60), saved: (await p.evaluate(() => localStorage.getItem("kroybela-auth")))?.includes("QA Enter Test") }; await ctx.close(); }
  await b.close(); fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); console.log(JSON.stringify(R).slice(0, 1800));
})();
