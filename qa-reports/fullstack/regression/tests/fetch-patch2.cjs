// QA-only: reads the desired upstream behaviour from a file on every call, so one server can be driven through many HTTP statuses.
const fs = require("fs"); const real = globalThis.fetch; const FILE = process.env.QA_MODE_FILE;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input.url || String(input); if (!url.includes("dummyjson.com")) return real(input, init);
  const mode = fs.readFileSync(FILE, "utf8").trim(); console.log(`[qa-fetch2] ${mode} ${url.slice(0, 50)}`);
  const code = parseInt(mode.replace("http", ""), 10);
  if (mode === "http204") return new Response(null, { status: 204 });
  if (mode === "http201") return real(input, init);
  if (mode === "http200") return real(input, init);
  if (!isNaN(code)) return new Response("upstream " + code, { status: code, headers: { "retry-after": "5" } });
  return real(input, init);
};
