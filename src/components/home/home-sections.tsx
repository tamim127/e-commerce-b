import { Fragment, Suspense, type ReactNode } from "react";
import { RecentlyViewed } from "@/components/discovery/recently-viewed";
import { TodayDealSection } from "@/components/discovery/today-deal-section";
import { SaleHero } from "@/components/sale/sale-hero";
import { IS_DEMO } from "@/config/app-mode";
import { DEFAULT_ORDER, type BuiltinBlock, type HomeBlock, type HeroBannerView } from "@/lib/home-layout";
import { getHomeLayoutView } from "@/services/content.service";
import { BentoPromos } from "./bento-promos";
import { HomeCategoryGrid, HomeProductList, HomePromoBanner, HomeRichText } from "./custom-sections";
import { FeaturedBrands } from "./featured-brands";
import { FeaturedCategories } from "./featured-categories";
import { FlashSaleSection } from "./flash-sale-section";
import { HeroSection } from "./hero-section";
import { NewsletterSection } from "./newsletter-section";
import { ProductShowcase } from "./product-showcase";
import { BlockSkeleton, ProductSectionSkeleton } from "./section-skeleton";
import { SpecialOffers } from "./special-offers";
import { Testimonials } from "./testimonials";
import { TrustBar } from "./trust-bar";

type Builtin = Extract<HomeBlock, { kind: "builtin" }>;

function builtin(b: Builtin, banners: HeroBannerView[]): ReactNode {
  switch (b.block) {
    case "saleHero":
      // Store-wide sale banner: only while a real FLASH_SALE campaign runs (nothing at all otherwise).
      return (
        <Suspense fallback={null}>
          <SaleHero />
        </Suspense>
      );
    case "hero":
      return (
        <Suspense fallback={<div className="h-[38rem] w-full animate-pulse bg-ink-200/60 [@media(max-height:640px)]:h-[31rem] sm:h-[34rem] lg:h-[36rem]" aria-hidden />}>
          <HeroSection banners={banners} />
        </Suspense>
      );
    case "trust":
      return <TrustBar items={b.items} />;
    case "categories":
      return (
        <Suspense fallback={<BlockSkeleton className="h-36 w-full" />}>
          <FeaturedCategories heading={b.heading} />
        </Suspense>
      );
    case "todayDeal":
      return (
        <Suspense fallback={null}>
          <TodayDealSection />
        </Suspense>
      );
    case "flashSale":
      return (
        <Suspense fallback={<ProductSectionSkeleton />}>
          <FlashSaleSection heading={b.heading} />
        </Suspense>
      );
    case "showcase":
      return (
        <Suspense fallback={<ProductSectionSkeleton count={10} />}>
          <ProductShowcase heading={b.heading} />
        </Suspense>
      );
    case "bento":
      return (
        <Suspense fallback={<BlockSkeleton className="h-[30rem] w-full" />}>
          <BentoPromos />
        </Suspense>
      );
    case "brands":
      return (
        <Suspense fallback={<BlockSkeleton className="h-32 w-full" />}>
          <FeaturedBrands heading={b.heading} />
        </Suspense>
      );
    case "recentlyViewed":
      return (
        <div className="container-page">
          <RecentlyViewed />
        </div>
      );
    case "newsletter":
      return <NewsletterSection heading={b.heading} body={b.body} />;
  }
}

function render(block: HomeBlock, banners: HeroBannerView[]): ReactNode {
  switch (block.kind) {
    case "builtin":
      return builtin(block, banners);
    case "products":
      return (
        <Suspense fallback={<ProductSectionSkeleton />}>
          <HomeProductList block={block} />
        </Suspense>
      );
    case "categories":
      return (
        <Suspense fallback={<BlockSkeleton className="h-36 w-full" />}>
          <HomeCategoryGrid block={block} />
        </Suspense>
      );
    case "text":
      return <HomeRichText block={block} />;
    case "promo":
      return <HomePromoBanner block={block} />;
  }
}

const defaultBlock = (block: BuiltinBlock): Builtin => ({ kind: "builtin", id: `default-${block}`, block, heading: null, body: null, items: [] });

/**
 * The home page body in the order the owner set in the admin homepage builder (hidden sections are left out).
 * Before the builder is set up: the default order, with any custom sections before the newsletter.
 */
export async function HomeSections() {
  const layout = await getHomeLayoutView();
  let blocks: HomeBlock[];
  if (layout.blocks) {
    blocks = layout.blocks;
  } else {
    blocks = DEFAULT_ORDER.map(defaultBlock);
    const at = blocks.findIndex((b) => b.kind === "builtin" && b.block === "newsletter");
    blocks.splice(at, 0, ...layout.extras);
  }
  return (
    <>
      {blocks.map((block) => (
        <Fragment key={block.id}>
          {render(block, layout.banners)}
          {/* Demo-only showcase blocks keep their place just before the newsletter. */}
          {IS_DEMO && block.kind === "builtin" && block.block === "recentlyViewed" ? (
            <>
              <SpecialOffers />
              <Testimonials />
            </>
          ) : null}
        </Fragment>
      ))}
    </>
  );
}
