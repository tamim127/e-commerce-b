import { Suspense } from "react";
import { OfflineBanner } from "@/components/layout/offline-banner";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { StorefrontExtras } from "@/components/conversion/storefront-extras";
import { SaleStrip } from "@/components/sale/sale-strip";

export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only z-100 rounded-lg bg-white px-4 py-2 font-semibold text-brand-800 shadow-float focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        মূল কনটেন্টে যান
      </a>
      <OfflineBanner />
      {/* Running sale campaign only (renders nothing otherwise). In the flow above the sticky header, never over it. */}
      <Suspense fallback={null}>
        <SaleStrip />
      </Suspense>
      {/* Not wrapped in <Suspense>: the header must be part of the first paint (see SiteHeader). */}
      <SiteHeader />
      {/*
        No <ViewTransition> around the content: measured on the demo build (A07), it started view transitions on the
        first load (streamed Suspense reveals) and added about 50-70 ms to LCP with no CLS gain. Route changes are plain.
      */}
      <div id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {children}
      </div>
      <SiteFooter />
      <StorefrontExtras />
      <Suspense fallback={null}>
        <MobileTabBar />
      </Suspense>
    </>
  );
}
