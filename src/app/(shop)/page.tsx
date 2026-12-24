import type { Metadata } from "next";
import { Suspense } from "react";
import { BentoPromos } from "@/components/home/bento-promos";
import { FeaturedBrands } from "@/components/home/featured-brands";
import { FeaturedCategories } from "@/components/home/featured-categories";
import { FlashSaleSection } from "@/components/home/flash-sale-section";
import { RecentlyViewed } from "@/components/discovery/recently-viewed";
import { TodayDealSection } from "@/components/discovery/today-deal-section";
import { HeroSection } from "@/components/home/hero-section";
import { NewsletterSection } from "@/components/home/newsletter-section";
import { ProductShowcase } from "@/components/home/product-showcase";
import { BlockSkeleton, ProductSectionSkeleton } from "@/components/home/section-skeleton";
import { JsonLd } from "@/components/seo/json-ld";
import { SITE_CONFIG } from "@/config/site";
import { IS_DEMO } from "@/config/app-mode";
import { SpecialOffers } from "@/components/home/special-offers";
import { Testimonials } from "@/components/home/testimonials";
import { TrustBar } from "@/components/home/trust-bar";
import { SaleHero } from "@/components/sale/sale-hero";

export const metadata: Metadata = {
  title: "হোম",
  description: SITE_CONFIG.description,
};

export default function HomePage() {
  return (
    // kb-reveal-sections: sections below the hero and trust bar fade/rise in as they scroll into view (CSS only).
    <main className="kb-reveal-sections flex-1 pb-4">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Organization",
              name: SITE_CONFIG.name,
              alternateName: SITE_CONFIG.nameEn,
              url: SITE_CONFIG.url,
              logo: `${SITE_CONFIG.url}/brand/kroybela-logo.png`,
              ...(SITE_CONFIG.supportEmail ? { email: SITE_CONFIG.supportEmail } : {}),
              ...(SITE_CONFIG.supportPhone ? { telephone: SITE_CONFIG.supportPhone } : {}),
            },
            {
              "@type": "WebSite",
              name: SITE_CONFIG.name,
              url: SITE_CONFIG.url,
              inLanguage: SITE_CONFIG.locale,
              potentialAction: { "@type": "SearchAction", target: `${SITE_CONFIG.url}/search?q={search_term_string}`, "query-input": "required name=search_term_string" },
            },
          ],
        }}
      />
      <h1 className="sr-only">{SITE_CONFIG.name} — {SITE_CONFIG.tagline}</h1>
      {/* Store-wide sale banner: only while a real FLASH_SALE campaign runs (nothing at all otherwise). */}
      <Suspense fallback={null}>
        <SaleHero />
      </Suspense>
      <Suspense fallback={<div className="h-[38rem] w-full animate-pulse bg-ink-200/60 [@media(max-height:640px)]:h-[31rem] sm:h-[34rem] lg:h-[36rem]" aria-hidden />}>
        <HeroSection />
      </Suspense>
      <TrustBar />
      <Suspense fallback={<BlockSkeleton className="h-36 w-full" />}>
        <FeaturedCategories />
      </Suspense>
      <Suspense fallback={null}>
        <TodayDealSection />
      </Suspense>
      <Suspense fallback={<ProductSectionSkeleton />}>
        <FlashSaleSection />
      </Suspense>
      <Suspense fallback={<ProductSectionSkeleton count={10} />}>
        <ProductShowcase />
      </Suspense>
      <Suspense fallback={<BlockSkeleton className="h-[30rem] w-full" />}>
        <BentoPromos />
      </Suspense>
      <Suspense fallback={<BlockSkeleton className="h-32 w-full" />}>
        <FeaturedBrands />
      </Suspense>
      <div className="container-page">
        <RecentlyViewed />
      </div>
      {IS_DEMO ? <SpecialOffers /> : null}
      <Testimonials />
      <NewsletterSection />
    </main>
  );
}
