import { formatPrice, toBengaliDigits } from "@/lib/format";
import { getHomeShowcase, type ShowcaseKey } from "@/lib/home-showcase";
import type { HeroBannerView } from "@/lib/home-layout";
import { BannerHero } from "./banner-hero";
import { HeroCarousel, type Bilingual, type HeroSlide } from "./hero-carousel";

interface SlideCopy {
  eyebrow: Bilingual;
  title: Bilingual;
  text: Bilingual;
  background: string;
  disc: string;
}

/** Copy and colours per slide. Discounts come from the catalogue, never from here. */
const SLIDE_COPY: Partial<Record<ShowcaseKey, SlideCopy>> = {
  gadgets: {
    eyebrow: { bn: "গ্যাজেট ও ইলেকট্রনিকস", en: "Gadgets & electronics" },
    title: { bn: "নতুন প্রযুক্তি, সঠিক দামে", en: "New tech, right price" },
    text: { bn: "স্মার্টফোন, ল্যাপটপ, অডিও ও প্রতিদিনের অ্যাক্সেসরিজ।", en: "Smartphones, laptops, audio and everyday accessories." },
    background: "#0e3a2f",
    disc: "#17543f",
  },
  fashion: {
    eyebrow: { bn: "ফ্যাশন", en: "Fashion" },
    title: { bn: "আপনার স্টাইল, আপনার পছন্দ", en: "Your style, your choice" },
    text: { bn: "ঘড়ি, জুতা, সানগ্লাস ও পোশাক, এক জায়গায়।", en: "Watches, shoes, sunglasses and clothing, in one place." },
    background: "#3a2419",
    disc: "#5a3826",
  },
  home: {
    eyebrow: { bn: "হোম ও লিভিং", en: "Home & living" },
    title: { bn: "ঘর সাজান নিজের মতো", en: "Make your home your own" },
    text: { bn: "আসবাব, সাজসজ্জা ও প্রতিদিনের প্রয়োজনীয় জিনিস।", en: "Furniture, décor and everyday essentials." },
    background: "#1d2a3b",
    disc: "#2d4058",
  },
  beauty: {
    eyebrow: { bn: "বিউটি ও কেয়ার", en: "Beauty & care" },
    title: { bn: "যত্নে থাকুক প্রতিদিন", en: "Care for every day" },
    text: { bn: "মেকআপ, স্কিনকেয়ার ও সুগন্ধি।", en: "Makeup, skincare and fragrance." },
    background: "#46202c",
    disc: "#682f41",
  },
};

/** The owner's hero banners (admin → Content) when any are live; otherwise slides built from the catalogue. */
export async function HeroSection({ banners = [] }: { banners?: HeroBannerView[] } = {}) {
  if (banners.length > 0) return <BannerHero banners={banners} />;
  const { hero } = await getHomeShowcase();
  const slides: HeroSlide[] = hero.flatMap((item) => {
    const copy = SLIDE_COPY[item.key];
    if (!copy) return [];
    return [
      {
        id: item.key,
        ...copy,
        badge:
          item.maxDiscount > 0
            ? { bn: `${toBengaliDigits(item.maxDiscount)}% পর্যন্ত ছাড়`, en: `Up to ${item.maxDiscount}% off` }
            : { bn: "নতুন সংগ্রহ", en: "New collection" },
        href: item.href,
        productHref: `/product/${item.product.slug}`,
        productName: item.product.name,
        price: formatPrice(item.product.price),
        image: item.product.images[0],
      },
    ];
  });

  return <HeroCarousel slides={slides} />;
}
