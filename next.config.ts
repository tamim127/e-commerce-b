import type { NextConfig } from "next";
import { privateCacheHeaderRules, publicCacheHeaderRules } from "./src/lib/edge-cache";

const isProd = process.env.NODE_ENV === "production";

/**
 * Content-Security-Policy for the production build.
 * - Next.js injects inline bootstrap scripts, so script/style need 'unsafe-inline' (a nonce-based policy needs dynamic rendering).
 * - Storefront images are served through /_next/image (same origin). The admin previews remote catalogue photos
 *   unoptimized, so the demo photo CDNs (images.remotePatterns below) are allowed in img-src as well.
 * - Add the checkout/payment provider origins to connect-src/frame-src/script-src when a real gateway is integrated.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://cdn.dummyjson.com https://images.pexels.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Isolated QA builds/dev servers use their own output folder so they never collide with a running dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Opt-in for the Docker image (set NEXT_OUTPUT=standalone at build time); `next start` and the QA harness keep the default output.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  images: {
    // Product photos come from the DummyJSON CDN (see services/remote/dummyjson.ts).
    remotePatterns: [
      { protocol: "https", hostname: "cdn.dummyjson.com" },
      // Demo category/product photos (backend/prisma/demo-photos.ts), Pexels license.
      { protocol: "https", hostname: "images.pexels.com", pathname: "/photos/**" },
    ],
  },
  /**
   * Same-origin proxy to the NestJS API (backend/). The browser only ever talks to this origin, so the session
   * cookie stays first-party and CSP `connect-src 'self'` does not need widening. Unset = no backend (demo mode).
   */
  async rewrites() {
    const api = process.env.API_INTERNAL_URL;
    if (!api) return [];
    return [
      { source: "/api/v1/:path*", destination: `${api.replace(/\/$/, "")}/api/v1/:path*` },
      { source: "/media/:path*", destination: `${api.replace(/\/$/, "")}/media/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // Cross-origin isolation of the window (popups opened by the page keep working; the payment gateway is a redirect).
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "X-Permitted-Cross-Domain-Policies", value: "none" },
          ...(isProd
            ? [
                // HSTS: browsers honour it only over HTTPS (the public Cloudflare hostname) and ignore it on http://127.0.0.1.
                // 6 months, no includeSubDomains/preload (the hostname sits under a shared public suffix; raise later on a real domain).
                { key: "Strict-Transport-Security", value: "max-age=15552000" },
                { key: "Content-Security-Policy", value: csp },
              ]
            : []),
        ],
      },
      // Anonymous public pages: CDN-cacheable HTML (rules and conditions: src/lib/edge-cache.ts). Declared after the
      // catch-all rule so its Cache-Control wins; every other route keeps Next's private/no-store default.
      ...privateCacheHeaderRules(),
      ...publicCacheHeaderRules(),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
