import { getAllProducts } from "@/services/catalog.service";

/**
 * Slug list used by the proxy to answer unknown /product/<slug> URLs with a real HTTP 404 (same data as sitemap.xml).
 * Demo mode only: in production the proxy reads `GET /products/slugs` from the API directly.
 */
export async function GET() {
  const products = await getAllProducts();
  return Response.json(
    products.map((p) => p.slug),
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
  );
}
