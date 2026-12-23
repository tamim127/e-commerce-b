import { Suspense, ViewTransition } from "react";
import { OfflineBanner } from "@/components/layout/offline-banner";
import { MobileTabBar } from "@/components/layout/mobile-tab-bar";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";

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
      {/* Not wrapped in <Suspense>: the header must be part of the first paint (see SiteHeader). */}
      <SiteHeader />
      {/*
        Page transition: on client navigations the content crossfades with a small rise (CSS .kb-page in globals.css).
        default="none" keeps it out of unrelated transitions; header, footer and tab bar stay put. Browser back/forward
        is never animated (React skips popstate), so scroll restoration is unaffected.
      */}
      <ViewTransition name="kb-page" update="kb-page" default="none">
        <div id="main-content" tabIndex={-1} className="flex flex-1 flex-col outline-none">
          {children}
        </div>
      </ViewTransition>
      <SiteFooter />
      <Suspense fallback={null}>
        <MobileTabBar />
      </Suspense>
    </>
  );
}
