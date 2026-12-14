import type { Brand } from "@/types";

export const BRANDS: Brand[] = [
  { id: "bazarplus", slug: "bazarplus", name: "BajarPlus Basics", logo: "/images/brands/bazarplus.svg", isFeatured: true },
  { id: "nordic-home", slug: "nordic-home", name: "Nordic Home", logo: "/images/brands/nordic-home.svg", isFeatured: true },
  { id: "techwave", slug: "techwave", name: "TechWave", logo: "/images/brands/techwave.svg", isFeatured: true },
  { id: "zenith-audio", slug: "zenith-audio", name: "Zenith Audio", logo: "/images/brands/zenith-audio.svg", isFeatured: true },
  { id: "greenleaf", slug: "greenleaf", name: "GreenLeaf", logo: "/images/brands/greenleaf.svg", isFeatured: true },
  { id: "sunrise-kitchen", slug: "sunrise-kitchen", name: "Sunrise Kitchen", logo: "/images/brands/sunrise-kitchen.svg", isFeatured: false },
  { id: "pagepro", slug: "pagepro", name: "PagePro", logo: "/images/brands/pagepro.svg", isFeatured: false },
  { id: "little-steps", slug: "little-steps", name: "Little Steps", logo: "/images/brands/little-steps.svg", isFeatured: false },
];

export const brandById = (id: string) => BRANDS.find((b) => b.id === id);
