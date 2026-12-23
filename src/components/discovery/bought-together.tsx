import { IS_DEMO } from "@/config/app-mode";
import { getBoughtTogether, isFeatureApiConfigured, BOUGHT_TOGETHER_MAX } from "@/lib/api/features-a13";
import { toCardProduct } from "@/lib/discovery";
import { getRelatedProducts } from "@/services/catalog.service";
import type { Product } from "@/types";
import { BoughtTogetherBundle } from "./bought-together-bundle";

/**
 * "Frequently bought together" (#10) under the product's buy box. Items come from
 * `GET /products/:slug/bought-together` (A14). Hidden while the endpoint has nothing (or does not exist yet).
 * Demo mode without an API shows same-category suggestions under an honest heading ("এর সাথে নিতে পারেন"),
 * never the "frequently bought" claim.
 */
export async function BoughtTogether({ product }: { product: Product }) {
  let items = await getBoughtTogether(product.slug);
  let source: "orders" | "suggested" = "orders";
  if (items.length === 0 && IS_DEMO && !isFeatureApiConfigured()) {
    const related = await getRelatedProducts(product, 8).catch(() => []);
    items = related.filter((p) => p.stock > 0 && p.slug !== product.slug).slice(0, BOUGHT_TOGETHER_MAX);
    source = "suggested";
  }
  if (items.length === 0) return null;
  // Cards need no long text: keep the client payload small.
  return <BoughtTogetherBundle products={[product, ...items].map(toCardProduct)} source={source} />;
}
