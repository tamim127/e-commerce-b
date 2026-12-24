import { connection } from "next/server";

/**
 * GET /api/time: the server's current time (epoch ms), never cached. Sale countdowns in cached pages use it to correct a
 * wrong phone/PC clock (src/lib/server-clock.ts). No input, no personal data.
 */
export async function GET() {
  await connection();
  return Response.json({ now: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}
