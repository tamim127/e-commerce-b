import { NextResponse, type NextRequest } from "next/server";
import { getSearchSuggestions } from "@/services/catalog.service";

/**
 * GET /api/search/suggestions?q=…
 * Product and category matches for the header search dropdown. Production: `GET /search/suggestions` on the API
 * (mapped to the same shape); demo: computed from the demo catalogue.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) {
    return NextResponse.json({ products: [], categories: [] });
  }
  try {
    return NextResponse.json(await getSearchSuggestions(q));
  } catch (error) {
    console.error("[suggestions] lookup failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ products: [], categories: [] }, { status: 503 });
  }
}
