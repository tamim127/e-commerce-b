import type { Metadata, Viewport } from "next";
import { Anek_Bangla } from "next/font/google";
import { LazyToaster } from "@/components/ui/lazy-toaster";
import { SITE_CONFIG } from "@/config/site";
import "./globals.css";

/**
 * Anek Bangla (owner request 2026-12-23: a more beautiful Bangla font; TL decision). Variable font: one file per
 * subset covers every weight the UI uses (400/500 body, 600/700/800 headings), so weight 800 (font-extrabold) is a
 * real face instead of synthetic bold (BUG-043). Only the wght axis is loaded (the wdth axis is not used).
 */
const bengaliFont = Anek_Bangla({
  subsets: ["bengali", "latin"],
  variable: "--font-bn",
  // "swap" always shows Anek Bangla once it arrives. With "optional" a slow first visit (e.g. through the tunnel)
  // kept the system Bengali font for the whole view, which looked like a different site. next/font adds a
  // metric-matched fallback face, so the swap causes little layout shift.
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_CONFIG.url),
  title: {
    default: `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`,
    template: `%s | ${SITE_CONFIG.name}`,
  },
  description: SITE_CONFIG.description,
  applicationName: SITE_CONFIG.name,
  // "./" resolves to each page's own path (without query), so ?sort=/?page= variants share one canonical.
  alternates: { canonical: "./" },
  openGraph: { type: "website", siteName: SITE_CONFIG.name, locale: "bn_BD", title: SITE_CONFIG.name, description: SITE_CONFIG.description, images: [{ url: "/brand/og-default.jpg", width: 1200, height: 630, alt: SITE_CONFIG.name }] },
  twitter: { card: "summary_large_image", title: SITE_CONFIG.name, description: SITE_CONFIG.description, images: ["/brand/og-default.jpg"] },
};

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={SITE_CONFIG.locale} className={`${bengaliFont.variable} h-full`}>
      <body className="flex min-h-full flex-col">
        {children}
        <LazyToaster />
      </body>
    </html>
  );
}
