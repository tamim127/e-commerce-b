const { chromium } = require("playwright-core"); const fs = require("fs"), path = require("path"); const BASE = "http://localhost:3209"; const R = {};
const EMAIL = "qa.user@example.test", PHONE = "01712345678", PW = "Passw0rd!x";
const FORMS = {
  LOGIN: { url: "/login", base: { email: EMAIL, password: PW }, req: ["email", "password"], email: "email", pw: ["password", 6] },
  REGISTER: { url: "/register", base: { fullName: "QA User", email: EMAIL, phone: PHONE, password: PW, confirmPassword: PW, terms: true }, req: ["fullName", "email", "phone", "password", "confirmPassword", "terms"], email: "email", phone: "phone", name: "fullName", pw: ["password", 8] },
  FORGOT: { url: "/forgot-password", base: { email: EMAIL }, req: ["email"], email: "email" },
  CONTACT: { url: "/contact", base: { name: "QA User", email: EMAIL, phone: "", subject: "@first", message: "This is a QA test message." }, req: ["name", "email", "subject", "message"], email: "email", phone: "phone", name: "name", text: ["message", 10, 1000] },
  NEWSLETTER: { url: "/", base: { "newsletter-email": EMAIL }, req: ["newsletter-email"], email: "newsletter-email", scope: "form:has(#newsletter-email)" },
  TRACK: { url: "/track-order", base: { orderNumber: "BP-261201-1001", phone: PHONE }, req: ["orderNumber", "phone"], phone: "phone" },
};
async function snap(p, scope, before) {
  return p.evaluate(({ scope, before }) => {
    const f = document.querySelector(scope); if (!f) { const toasts0 = [...document.querySelectorAll('[data-sonner-toast]')].map((t) => t.innerText.replace(/\s+/g, ' ').slice(0, 90)); const after0 = document.body.innerText.split('\n').map((s) => s.trim()).filter(Boolean); return { gone: true, errs: {}, invalid: [], toasts: toasts0, newText: after0.filter((l) => !before.includes(l)).slice(0, 4), values: {}, url: location.pathname + location.search, btnDisabled: null, btnText: null }; } const errs = {}; f.querySelectorAll("[role=alert]").forEach((e) => { const id = e.id.replace(/-error$/, "") || "?"; if (e.textContent.trim()) errs[id] = e.textContent.trim().slice(0, 60); });
    const invalid = [...f.querySelectorAll("[aria-invalid=true]")].map((i) => i.id || i.name);
    const toasts = [...document.querySelectorAll("[data-sonner-toast]")].map((t) => t.innerText.replace(/\s+/g, " ").slice(0, 90));
    const after = document.body.innerText.split("\n").map((s) => s.trim()).filter(Boolean); const newText = after.filter((l) => !before.includes(l) && !Object.values(errs).includes(l)).slice(0, 4);
    const values = Object.fromEntries([...f.querySelectorAll("input,select,textarea")].filter((i) => i.type !== "checkbox").map((i) => [i.id || i.name, (i.value || "").slice(0, 30)]));
    const btn = f.querySelector("button[type=submit]"); return { errs, invalid, toasts, newText, values, url: location.pathname + location.search, btnDisabled: btn ? btn.disabled : null, btnText: btn ? btn.textContent.trim().slice(0, 30) : null };
  }, { scope, before });
}
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  for (const [name, F] of Object.entries(FORMS)) {
    R[name] = {}; const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage(); const scope = F.scope || "main form"; const net = [];
    p.on("request", (r) => { const u = r.url(); if (!u.startsWith(BASE + "/_next") && !/\.(png|jpg|webp|woff2|css|js|ico)/.test(u) && r.method() !== "GET") net.push(r.method() + " " + u.replace(BASE, "").slice(0, 60)); });
    const open = async () => { await p.goto(BASE + F.url, { waitUntil: "load" }); await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: "load" }); await p.waitForTimeout(500); if (F.url === "/") { await p.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" })); await p.waitForSelector("#newsletter-email", { timeout: 15000 }).catch(() => {}); } };
    const fill = async (vals) => { for (const [k, v] of Object.entries(vals)) { const el = p.locator(`${scope} [id='${k}'],${scope} [name='${k}']`).first(); const tag = await el.evaluate((e) => e.tagName + ":" + e.type); if (tag.endsWith("checkbox")) { if (v) await el.check(); else await el.uncheck(); } else if (tag.startsWith("SELECT")) { if (v === "@first") { const val = await el.evaluate((s) => [...s.options].find((o) => o.value)?.value); await el.selectOption(val); } else if (v) await el.selectOption(v); } else await el.fill(String(v)); } };
    const run = async (id, over, opts = {}) => { await open(); const before = await p.evaluate(() => document.body.innerText.split("\n").map((s) => s.trim()).filter(Boolean)); net.length = 0; await fill({ ...F.base, ...over }); const sub = p.locator(`${scope} button[type=submit]`).first(); if (opts.double) { await sub.dblclick(); } else if (opts.enter) { await p.locator(`${scope} input`).last().press("Enter").catch(async () => await sub.click()); } else await sub.click(); await p.waitForTimeout(opts.early ? 150 : 1700); const s = await snap(p, scope, before); s.net = [...net]; R[name][id] = s; return s; };
    const email = F.email, phone = F.phone;
    await run("empty", Object.fromEntries(Object.keys(F.base).map((k) => [k, typeof F.base[k] === "boolean" ? false : ""])));
    for (const k of F.req) await run("missing-" + k, { [k]: typeof F.base[k] === "boolean" ? false : "" });
    if (email) { for (const [i, v] of ["plainaddress", "a@b", "a@@b.com", "a b@c.com", "ঘ@example.com", "@example.com"].entries()) await run("email-bad-" + i, { [email]: v }); for (const [i, v] of ["qa.user+tag@example.test", "UPPER@Example.TEST", "x@sub.domain.example.org", " qa.user@example.test "].entries()) await run("email-ok-" + i, { [email]: v }); }
    if (phone) { for (const [i, v] of ["+8801712345678", "8801712345678", "01712-345678", "০১৭১২৩৪৫৬৭৮", "01712 345 678", "+14155552671"].entries()) await run("phone-intl-" + i, { [phone]: v }); for (const [i, v] of ["123", "abcdefghijk", "01212345678", "0171234567", "017123456789"].entries()) await run("phone-bad-" + i, { [phone]: v }); }
    const nm = F.name || "name"; if (F.name) { await run("name-1char", { [nm]: "A" }); await run("name-2char", { [nm]: "রহ" }); await run("name-ws", { [nm]: "     " }); await run("name-trim", { [nm]: "   QA Trim   " }); await run("name-special", { [nm]: "O'Brien <b>&\"x\"</b>" }); await run("name-bengali", { [nm]: "মোঃ রহিম উদ্দিন" }); await run("name-emoji", { [nm]: "QA 😀 User" }); await run("name-500", { [nm]: "ক".repeat(500) }); }
    if (F.text) { const [t, mn, mx] = F.text; await run("text-9", { [t]: "a".repeat(mn - 1) }); await run("text-10", { [t]: "a".repeat(mn - 1) + "1" /* CHANGED: policy now requires a digit (BUG-029/forms fix) */ }); await run("text-1000", { [t]: "a".repeat(mx) }); await run("text-1001", { [t]: "a".repeat(mx + 1) }); await run("text-5000", { [t]: "a".repeat(5000) }); await run("text-ws", { [t]: "           " }); await run("text-special", { [t]: "<script>alert(1)</script> & \"quotes\" 'single' \\ / % $" }); await run("text-bengali", { [t]: "আমি একটি পরীক্ষামূলক বার্তা পাঠাচ্ছি।" }); await run("text-emoji", { [t]: "Great shop 😀🎉 thanks!!" }); }
    if (F.pw) { const [pf, mn] = F.pw; await run("pw-short", { [pf]: "a".repeat(mn - 1), ...(F.base.confirmPassword ? { confirmPassword: "a".repeat(mn - 1) } : {}) }); await run("pw-min", { [pf]: "a".repeat(mn - 1) + "1" /* CHANGED: policy now requires a digit (BUG-029/forms fix) */, ...(F.base.confirmPassword ? { confirmPassword: "a".repeat(mn - 1) + "1" /* CHANGED: policy now requires a digit (BUG-029/forms fix) */ } : {}) }); if (F.base.confirmPassword) await run("pw-mismatch", { confirmPassword: PW + "x" }); await run("pw-spaces", { [pf]: "        ", ...(F.base.confirmPassword ? { confirmPassword: "        " } : {}) }); }
    await run("ok"); await run("ok-double", {}, { double: true }); await run("ok-enter", {}, { enter: true }); await run("ok-early", {}, { early: true });
    // offline submission
    await open(); await fill(F.base); await ctx.setOffline(true); await p.locator(`${scope} button[type=submit]`).first().click(); await p.waitForTimeout(1700); R[name]["offline"] = await snap(p, scope, []); await ctx.setOffline(false);
    // keyboard order
    await open(); const order = []; await p.locator(`${scope} input,${scope} select,${scope} textarea`).first().focus(); for (let i = 0; i < 9; i++) { order.push(await p.evaluate(() => (document.activeElement.id || document.activeElement.name || document.activeElement.tagName) + ":" + document.activeElement.tagName)); await p.keyboard.press("Tab"); } R[name]["tab-order"] = order;
    // attrs
    R[name]["attrs"] = await p.evaluate((scope) => [...document.querySelector(scope).querySelectorAll("input,select,textarea")].map((i) => ({ id: i.id || i.name, type: i.type, ac: i.autocomplete, req: i.required, ariaReq: i.getAttribute("aria-required"), maxLen: i.maxLength, label: !!(i.labels && i.labels.length) || !!i.getAttribute("aria-label") })), scope);
    // after invalid submit retain values; error clearing
    if (email) { await open(); await fill({ ...F.base, [email]: "bad" }); await p.locator(`${scope} button[type=submit]`).first().click(); await p.waitForTimeout(500); const e1 = await snap(p, scope, []); await p.locator(`[id='${email}']`).fill(EMAIL); await p.locator(`[id='${email}']`).blur(); await p.waitForTimeout(500); const e2 = await snap(p, scope, []); R[name]["error-clear"] = { before: e1.errs, after: e2.errs, valuesKept: e1.values }; await p.locator(`[id='${email}']`).fill("bad2"); await p.waitForTimeout(300); const e3 = await snap(p, scope, []); R[name]["error-live"] = { afterTypingBad: e3.errs }; }
    fs.writeFileSync(path.resolve(__dirname, "../logs/forms.json"), JSON.stringify(R, null, 1)); console.log(name, "done", Object.keys(R[name]).length, "trials");
    await ctx.close();
  }
  await b.close();
})();
