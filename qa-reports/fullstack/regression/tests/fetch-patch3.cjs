// QA-only: edge-case product data for separate server instances.
const real = globalThis.fetch; const MODE = process.env.QA_EDGE || "edge";
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || String(input); if (!url.includes("dummyjson.com/products")) return real(input, init);
  const r = await real(input, init); const j = await r.json(); const P = j.products;
  if (MODE === "edge") {
    P[0].title = "অত্যন্ত লম্বা পণ্যের নাম পরীক্ষা ".repeat(10); P[1].title = "Supercalifragilisticexpialidocious".repeat(4);
    P[2].description = "এটি একটি দীর্ঘ বিবরণ পরীক্ষা। ".repeat(250).slice(0, 5000);
    P[3].images = []; P[3].thumbnail = "";
    P[4].price = 0; P[4].discountPercentage = 0; P[5].stock = 0; P[5].availabilityStatus = "Out of Stock";
    P[6].title = ""; P[7].price = 99999999.99; P[8].rating = 0; P[8].reviews = []; P[9].price = -5;
    P[10].title = "<img src=x onerror=alert(1)> & \"quotes\" 'single' 😀"; P[11].brand = "ব্র্যান্ড ".repeat(40);
  } else if (MODE === "many") {
    const out = []; for (let k = 0; k < 5; k++) for (const p of P) out.push({ ...p, id: p.id + 1000 * k, title: k ? `${p.title} #${k}` : p.title, sku: p.sku + "-" + k }); j.products = out;
  }
  return new Response(JSON.stringify(j), { status: 200, headers: { "content-type": "application/json" } });
};
