import { formatPrice, toBengaliDigits } from "@/lib/format";
import { getHomeShowcase, type ShowcaseKey } from "@/lib/home-showcase";
import { HeroCarousel, type HeroSlide } from "./hero-carousel";

/** Copy and colours per slide. Discounts come from the catalogue, never from here. */
const SLIDE_COPY: Partial<Record<ShowcaseKey, { eyebrow: string; title: string; text: string; background: string; disc: string }>> = {
  gadgets: {
    eyebrow: "গ্যাজেট ও ইলেকট্রনিকস",
    title: "নতুন প্রযুক্তি, সঠিক দামে",
    text: "স্মার্টফোন, ল্যাপটপ, অডিও ও প্রতিদিনের অ্যাক্সেসরিজ।",
    background: "#0e3a2f",
    disc: "#17543f",
  },
  fashion: {
    eyebrow: "ফ্যাশন",
    title: "আপনার স্টাইল, আপনার পছন্দ",
    text: "ঘড়ি, জুতা, সানগ্লাস ও পোশাক, এক জায়গায়।",
    background: "#3a2419",
    disc: "#5a3826",
  },
  home: {
    eyebrow: "হোম ও লিভিং",
    title: "ঘর সাজান নিজের মতো",
    text: "আসবাব, সাজসজ্জা ও প্রতিদিনের প্রয়োজনীয় জিনিস।",
    background: "#1d2a3b",
    disc: "#2d4058",
  },
  beauty: {
    eyebrow: "বিউটি ও কেয়ার",
    title: "যত্নে থাকুক প্রতিদিন",
    text: "মেকআপ, স্কিনকেয়ার ও সুগন্ধি।",
    background: "#46202c",
    disc: "#682f41",
  },
};

export async function HeroSection() {
  const { hero } = await getHomeShowcase();
  const slides: HeroSlide[] = hero.flatMap((item) => {
    const copy = SLIDE_COPY[item.key];
    if (!copy) return [];
    return [
      {
        id: item.key,
        ...copy,
        badge: item.maxDiscount > 0 ? `${toBengaliDigits(item.maxDiscount)}% পর্যন্ত ছাড়` : "নতুন সংগ্রহ",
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
