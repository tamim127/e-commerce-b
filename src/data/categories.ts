import type { Category } from "@/types";

const base = (c: Omit<Category, "image" | "icon" | "description" | "filterableAttributes" | "order"> & {
  description: string;
  filterableAttributes?: string[];
  order?: number;
}): Category => ({
  image: `/images/categories/${c.slug}.svg`,
  icon: c.slug,
  filterableAttributes: c.filterableAttributes ?? [],
  order: c.order ?? 0,
  ...c,
});

export const CATEGORIES: Category[] = [
  base({ id: "fashion", slug: "fashion", name: "ফ্যাশন", nameEn: "Fashion & Clothing", parentId: null, order: 1, description: "পুরুষ, মহিলা ও কিডস পোশাক, জুতা ও আনুষাঙ্গিক।", filterableAttributes: ["fabric", "size", "color"] }),
  base({ id: "electronics", slug: "electronics", name: "ইলেকট্রনিকস", nameEn: "Electronics & Gadgets", parentId: null, order: 2, description: "গ্যাজেট, অডিও, স্মার্ট ডিভাইস ও কম্পিউটার অ্যাকসেসরিজ।", filterableAttributes: ["brand", "warranty", "storage"] }),
  base({ id: "home-living", slug: "home-living", name: "হোম লিভিং", nameEn: "Home & Living", parentId: null, order: 3, description: "বিছানার চাদর, তোয়ালে ও দৈনন্দিন ঘরের প্রয়োজনীয় জিনিস।", filterableAttributes: ["material", "color"] }),
  base({ id: "home-decor", slug: "home-decor", name: "হোম ডেকর", nameEn: "Home Decoration", parentId: null, order: 4, description: "দেয়ালের সাজ, ফুলদানি ও ঘর সাজানোর জিনিস।", filterableAttributes: ["material", "dimensions", "color"] }),
  base({ id: "kitchen", slug: "kitchen", name: "কিচেন", nameEn: "Kitchen Accessories", parentId: null, order: 5, description: "রান্নার পাত্র, ছুরি ও কিচেন টুলস।", filterableAttributes: ["material", "brand"] }),
  base({ id: "beauty", slug: "beauty", name: "বিউটি", nameEn: "Beauty & Personal Care", parentId: null, order: 6, description: "ত্বক ও চুলের যত্ন, মেকআপ ও পার্সোনাল কেয়ার।", filterableAttributes: ["skinType", "brand"] }),
  base({ id: "grocery", slug: "grocery", name: "গ্রোসারি", nameEn: "Grocery", parentId: null, order: 7, description: "চাল, মধু, মসলা ও দৈনন্দিন খাবার।", filterableAttributes: ["weight", "brand"] }),
  base({ id: "sports", slug: "sports", name: "স্পোর্টস", nameEn: "Sports & Outdoors", parentId: null, order: 8, description: "যোগব্যায়াম, ফিটনেস ও আউটডোর সরঞ্জাম।", filterableAttributes: ["material", "color"] }),
  base({ id: "books", slug: "books", name: "বই ও স্টেশনারি", nameEn: "Books & Stationery", parentId: null, order: 9, description: "বই, খাতা, কলম ও অফিস স্টেশনারি।", filterableAttributes: ["author", "pages"] }),
  base({ id: "baby-kids", slug: "baby-kids", name: "বেবি ও কিডস", nameEn: "Baby & Kids", parentId: null, order: 10, description: "শিশুদের পোশাক, খেলনা ও যত্নের পণ্য।", filterableAttributes: ["ageGroup", "size", "material"] }),
  base({ id: "gifts", slug: "gifts", name: "গিফট ও লাইফস্টাইল", nameEn: "Gifts & Lifestyle", parentId: null, order: 11, description: "উপহার সেট, ব্যক্তিগত অ্যাকসেসরিজ ও বিশেষ উপলক্ষের জিনিস।", filterableAttributes: ["occasion", "color"] }),

  base({ id: "men-clothing", slug: "men-clothing", name: "পুরুষদের পোশাক", nameEn: "Men's Clothing", parentId: "fashion", description: "পাঞ্জাবি, শার্ট ও কেজুয়াল পোশাক।", filterableAttributes: ["fabric", "size"] }),
  base({ id: "women-clothing", slug: "women-clothing", name: "নারীদের পোশাক", nameEn: "Women's Clothing", parentId: "fashion", description: "কুর্তি, শাড়ি ও ওয়েস্টার্ন পোশাক।", filterableAttributes: ["fabric", "size"] }),
  base({ id: "footwear", slug: "footwear", name: "জুতা", nameEn: "Footwear", parentId: "fashion", description: "স্নিকার্স, স্যান্ডেল ও ফরমাল জুতা।", filterableAttributes: ["size", "color"] }),
  base({ id: "mobile-accessories", slug: "mobile-accessories", name: "মোবাইল অ্যাকসেসরিজ", nameEn: "Mobile Accessories", parentId: "electronics", description: "পাওয়ার ব্যাংক, ইয়ারবাড ও চার্জার।", filterableAttributes: ["brand", "warranty"] }),
  base({ id: "computer-accessories", slug: "computer-accessories", name: "কম্পিউটার অ্যাকসেসরিজ", nameEn: "Computer Accessories", parentId: "electronics", description: "কিবোর্ড, মাউস ও স্টোরেজ।", filterableAttributes: ["brand", "warranty"] }),
];

export const TOP_CATEGORIES = CATEGORIES.filter((c) => c.parentId === null).sort((a, b) => a.order - b.order);

export function subcategoriesOf(parentId: string): Category[] {
  return CATEGORIES.filter((c) => c.parentId === parentId);
}
