import { NextResponse, type NextRequest } from "next/server";
import { getAllCategories, searchProducts } from "@/services/catalog.service";

/**
 * GET /api/search/suggestions?q=…
 * Returns a small set of product and category matches for the header search dropdown.
 * Shape is API-ready so the same response can come from NestJS later.
 */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  if (q.length < 2) {
    return NextResponse.json({ products: [], categories: [] });
  }

  const [products, categories] = await Promise.all([searchProducts(q), getAllCategories()]);
  const needle = q.toLowerCase();

  return NextResponse.json({
    products: products.slice(0, 5).map((p) => ({ slug: p.slug, name: p.name, image: p.images[0], price: p.price })),
    categories: categories
      .filter((c) => c.name.toLowerCase().includes(needle) || c.nameEn.toLowerCase().includes(needle))
      .slice(0, 4)
      .map((c) => ({ slug: c.slug, name: c.name })),
  });
}
