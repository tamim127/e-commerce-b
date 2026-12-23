import type { Metadata, Viewport } from "next";
import { Hind_Siliguri } from "next/font/google";
import { LazyToaster } from "@/components/ui/lazy-toaster";
import { SITE_CONFIG } from "@/config/site";
import "./globals.css";

const bengaliFont = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-bn",
  // "optional" never swaps after first paint, so late font arrival cannot reflow the page (CLS). On a slow first visit the system Bengali font is used for that view.
  display: "optional",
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
