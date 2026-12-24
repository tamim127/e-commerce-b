"use server";
/**
 * Agent 13 read-only Server Functions for client components that need catalogue data on demand:
 * recently viewed cards (#9) and the quick view dialog (#11). They go through the catalogue service, so demo and
 * production behave like the rest of the storefront and reuse its cached reads (no new API load).
 * Inputs come from the browser: validated and capped; only public product data is returned.
 */
import { getAllProducts, getProductBySlug } from "@/services/catalog.service";
import type { Product } from "@/types";
import { cleanSlugList, isSafeSlug, toCardProduct } from "@/lib/discovery";

/** Products for the given slugs, in the given order (max 12); unknown or inactive slugs are skipped. */
export async function loadProductsBySlugs(slugs: unknown): Promise<Product[]> {
  const wanted = cleanSlugList(slugs);
  if (wanted.length === 0) return [];
  const bySlug = new Map((await getAllProducts()).map((p) => [p.slug, p]));
  return wanted.map((slug) => bySlug.get(slug)).filter((p): p is Product => Boolean(p)).map(toCardProduct);
}

/** Full product for the quick view dialog, or null when it does not exist (any more). */
export async function loadQuickViewProduct(slug: unknown): Promise<Product | null> {
  if (!isSafeSlug(slug)) return null;
  const product = await getProductBySlug(slug);
  return product ?? null;
}
