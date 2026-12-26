import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/site";
import { getAllCategories, getAllProducts } from "@/services/catalog.service";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = SITE_CONFIG.url;
  const now = new Date();
  const staticPaths = ["/", "/categories", "/search", "/about", "/contact", "/privacy-policy", "/terms", "/return-policy", "/track-order"];
  const [categories, products] = await Promise.all([getAllCategories(), getAllProducts()]);

  return [
    ...staticPaths.map((path) => ({ url: `${base}${path}`, lastModified: now, changeFrequency: "weekly" as const, priority: path === "/" ? 1 : 0.6 })),
    ...categories.map((c) => ({ url: `${base}/category/${c.slug}`, lastModified: now, changeFrequency: "daily" as const, priority: 0.8 })),
    ...products.map((p) => ({ url: `${base}/product/${p.slug}`, lastModified: new Date(p.createdAt), changeFrequency: "weekly" as const, priority: 0.7 })),
  ];
}
