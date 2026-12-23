// QA-only preload: simulates DummyJSON outages for a separate server instance. Not part of the app.
const mode = process.env.QA_MODE || "ok"; const real = globalThis.fetch; let calls = 0;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || String(input);
  if (!url.includes("dummyjson.com")) return real(input, init);
  calls++; console.log(`[qa-fetch] mode=${mode} call#${calls} ${url.slice(0, 60)}`);
  if (mode === "fail") throw new TypeError("fetch failed (QA simulated network failure)");
  if (mode === "http500") return new Response("boom", { status: 500 });
  if (mode === "http429") return new Response("slow down", { status: 429 });
  if (mode === "http404") return new Response("nope", { status: 404 });
  if (mode === "badjson") return new Response("<html>not json</html>", { status: 200, headers: { "content-type": "application/json" } });
  if (mode === "empty") return new Response(JSON.stringify({ products: [], total: 0, skip: 0, limit: 0 }), { status: 200, headers: { "content-type": "application/json" } });
  if (mode === "slow10" || mode === "slow30") { await new Promise((r) => setTimeout(r, mode === "slow10" ? 10000 : 30000)); return real(input, init); }
  if (mode === "hang") return new Promise(() => {});
  if (mode === "partial") { const r = await real(input, init); const j = await r.json(); j.products = j.products.map((p, i) => i % 3 === 0 ? { id: p.id, title: p.title } : i % 3 === 1 ? { ...p, images: null, thumbnail: undefined, price: null, rating: undefined, reviews: undefined, tags: null, brand: undefined, category: p.category, description: null } : p); return new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } }); }
  return real(input, init);
};
