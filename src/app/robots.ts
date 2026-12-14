import type { MetadataRoute } from "next";
import { SITE_CONFIG } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Account, cart and checkout pages are personal and should not be indexed.
        disallow: ["/account", "/cart", "/checkout", "/wishlist", "/login", "/register", "/forgot-password", "/api/"],
      },
    ],
    sitemap: `${SITE_CONFIG.url}/sitemap.xml`,
  };
}
