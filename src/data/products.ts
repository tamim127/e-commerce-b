import { BRANDS } from "./brands";
import type { AttributeValue, Product, ProductAttribute, ProductVariant, VariantOptionDefinition } from "@/types";

type Seed = {
  slug: string;
  name: string;
  description: string;
  categoryId: string;
  brandId: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  rating: number;
  reviewsCount: number;
  attributes?: Array<[string, string, AttributeValue, string?]>;
  variantOptions?: VariantOptionDefinition[];
  tags?: string[];
  isFeatured?: boolean;
  createdAt: string;
  deliveryDays?: number;
};

/** Build the cartesian product of option values into purchasable variants. */
function buildVariants(options: VariantOptionDefinition[] | undefined, slug: string, price: number, stock: number): ProductVariant[] {
  if (!options || options.length === 0) return [];
  let combos: Record<string, string>[] = [{}];
  for (const option of options) {
    combos = combos.flatMap((combo) => option.values.map((value) => ({ ...combo, [option.key]: value })));
  }
  const perVariantStock = Math.max(1, Math.floor(stock / combos.length));
  return combos.map((combo, index) => ({
    id: `${slug}-v${index + 1}`,
    sku: `${slug.toUpperCase().slice(0, 12)}-${index + 1}`,
    options: combo,
    price,
    stock: perVariantStock,
  }));
}

const SEEDS: Seed[] = [
  {
    slug: "ban-cotton-panjabi", name: "প্রিমিয়াম কটন পাঞ্জাবি", description: "নরম সুতির কাপড়ে তৈরি, ঈদ ও বিশেষ অনুষ্ঠানের জন্য আরামদায়ক পাঞ্জাবি।",
    categoryId: "men-clothing", brandId: "bazarplus", price: 1290, compareAtPrice: 1800, stock: 120, rating: 4.6, reviewsCount: 342,
    attributes: [["fabric", "কাপড়", "সুতি (Cotton)"], ["fit", "ফিট", "রেগুলার"]],
    variantOptions: [{ key: "color", label: "রং", values: ["সাদা", "নীল", "খয়েরি"] }, { key: "size", label: "সাইজ", values: ["M", "L", "XL", "XXL"] }],
    tags: ["ঈদ", "কটন"], isFeatured: true, createdAt: "2026-11-02", deliveryDays: 3,
  },
  {
    slug: "ban-kurti", name: "এমব্রয়ডারি কুর্তি", description: "হাতের কাজ করা হালকা ও আরামদায়ক দৈনন্দিন কুর্তি।",
    categoryId: "women-clothing", brandId: "bazarplus", price: 850, compareAtPrice: 1100, stock: 90, rating: 4.4, reviewsCount: 215,
    attributes: [["fabric", "কাপড়", "লিনেন"], ["fit", "ফিট", "লুজ"]],
    variantOptions: [{ key: "color", label: "রং", values: ["গোলাপি", "সবুজ"] }, { key: "size", label: "সাইজ", values: ["S", "M", "L"] }],
    tags: ["নতুন"], isFeatured: true, createdAt: "2026-12-01", deliveryDays: 3,
  },
  {
    slug: "ban-sneakers", name: "ক্যাজুয়াল স্নিকার্স", description: "হালকা ওজন ও ভালো গ্রিপের প্রতিদিনের স্নিকার্স।",
    categoryId: "footwear", brandId: "bazarplus", price: 1490, compareAtPrice: 2200, stock: 60, rating: 4.3, reviewsCount: 188,
    attributes: [["material", "উপাদান", "ক্যানভাস ও রাবার"]],
    variantOptions: [{ key: "color", label: "রং", values: ["কালো", "সাদা"] }, { key: "size", label: "সাইজ", values: ["40", "41", "42", "43"] }],
    tags: ["জুতা"], isFeatured: true, createdAt: "2026-10-18", deliveryDays: 4,
  },
  {
    slug: "ban-wallet", name: "লেদার ওয়ালেট", description: "আসল চামড়ার স্লিম ওয়ালেট, একাধিক কার্ড স্লট সহ।",
    categoryId: "gifts", brandId: "bazarplus", price: 650, compareAtPrice: 900, stock: 200, rating: 4.7, reviewsCount: 97,
    attributes: [["material", "উপাদান", "লেদার"]],
    variantOptions: [{ key: "color", label: "রং", values: ["কালো", "বাদামি"] }],
    tags: ["উপহার"], createdAt: "2026-09-25", deliveryDays: 2,
  },
  {
    slug: "el-earbuds", name: "ওয়্যারলেস ইয়ারবাড", description: "নয়েজ কমানোর প্রযুক্তি, ২৪ ঘণ্টা ব্যাটারি ব্যাকআপ সহ ওয়্যারলেস ইয়ারবাড।",
    categoryId: "mobile-accessories", brandId: "zenith-audio", price: 2490, compareAtPrice: 3500, stock: 75, rating: 4.5, reviewsCount: 512,
    attributes: [["warranty", "ওয়ারেন্টি", 12, "মাস"], ["battery", "ব্যাটারি", 24, "ঘণ্টা"]],
    variantOptions: [{ key: "color", label: "রং", values: ["কালো", "সাদা"] }],
    tags: ["অডিও"], isFeatured: true, createdAt: "2026-11-20", deliveryDays: 2,
  },
  {
    slug: "el-powerbank", name: "১০০০০ mAh পাওয়ার ব্যাংক", description: "দ্রুত চার্জিং, দুটি পোর্ট ও স্লিম ডিজাইনের পাওয়ার ব্যাংক।",
    categoryId: "mobile-accessories", brandId: "techwave", price: 1690, compareAtPrice: 2100, stock: 140, rating: 4.4, reviewsCount: 276,
    attributes: [["capacity", "ক্ষমতা", 10000, "mAh"], ["warranty", "ওয়ারেন্টি", 6, "মাস"]],
    variantOptions: [{ key: "color", label: "রং", values: ["কালো", "নীল"] }],
    tags: ["চার্জার"], isFeatured: true, createdAt: "2026-08-14", deliveryDays: 2,
  },
  {
    slug: "el-smartwatch", name: "স্মার্টওয়াচ প্রো", description: "হার্ট রেট ও স্টেপ ট্র্যাকিং সহ স্মার্টওয়াচ, AMOLED ডিসপ্লে।",
    categoryId: "electronics", brandId: "techwave", price: 4990, compareAtPrice: 6500, stock: 30, rating: 4.2, reviewsCount: 134,
    attributes: [["display", "ডিসপ্লে", "AMOLED 1.4\""], ["warranty", "ওয়ারেন্টি", 12, "মাস"], ["storage", "স্টোরেজ", 4, "GB"]],
    variantOptions: [{ key: "color", label: "রং", values: ["কালো", "রুপালি"] }],
    tags: ["স্মার্ট"], isFeatured: true, createdAt: "2026-12-05", deliveryDays: 3,
  },
  {
    slug: "el-keyboard", name: "মেকানিকাল গেমিং কিবোর্ড", description: "RGB ব্যাকলাইট, ব্লু সুইচ ও টেকসই অ্যালুমিনিয়াম ফ্রেম।",
    categoryId: "computer-accessories", brandId: "techwave", price: 3290, compareAtPrice: 3990, stock: 45, rating: 4.6, reviewsCount: 189,
    attributes: [["switch", "সুইচ", "ব্লু"], ["warranty", "ওয়ারেন্টি", 24, "মাস"]],
    variantOptions: [{ key: "layout", label: "লেআউট", values: ["ফুল সাইজ", "টেনকিলেস"] }],
    tags: ["গেমিং"], createdAt: "2026-07-30", deliveryDays: 3,
  },
  {
    slug: "hl-bedsheet", name: "ডাবল বেডশিট সেট", description: "১০০% কটন, ২ বালিশের কভার সহ টেকসই ডাবল বেডশিট।",
    categoryId: "home-living", brandId: "nordic-home", price: 1450, compareAtPrice: 1990, stock: 80, rating: 4.5, reviewsCount: 143,
    attributes: [["material", "উপাদান", "১০০% কটন"], ["dimensions", "মাপ", "৯০×১০০", "ইঞ্চি"]],
    variantOptions: [{ key: "color", label: "রং", values: ["ধূসর", "নীল", "ক্রিম"] }],
    tags: ["বেডিং"], isFeatured: true, createdAt: "2026-10-05", deliveryDays: 4,
  },
  {
    slug: "hl-towel-set", name: "তোয়ালে সেট (৪ পিস)", description: "অত্যন্ত শোষণক্ষম মাইক্রোফাইবার তোয়ালে, দৈনন্দিন ব্যবহারের জন্য।",
    categoryId: "home-living", brandId: "nordic-home", price: 690, compareAtPrice: 950, stock: 160, rating: 4.3, reviewsCount: 88,
    attributes: [["material", "উপাদান", "মাইক্রোফাইবার"]],
    variantOptions: [{ key: "color", label: "রং", values: ["সাদা", "ধূসর"] }],
    tags: ["বাথ"], createdAt: "2026-06-18", deliveryDays: 3,
  },
  {
    slug: "hd-wall-clock", name: "মডার্ন ওয়াল ক্লক", description: "নীরব কাঁটা ও মিনিমাল ডিজাইনের দেয়াল ঘড়ি, লিভিং রুমের জন্য আদর্শ।",
    categoryId: "home-decor", brandId: "nordic-home", price: 980, compareAtPrice: 1300, stock: 50, rating: 4.4, reviewsCount: 61,
    attributes: [["material", "উপাদান", "কাঠ ও কাচ"], ["dimensions", "মাপ", "৩০ সেমি", "সেমি"]],
    variantOptions: [{ key: "color", label: "রং", values: ["কালো", "বাদামি"] }],
    tags: ["ডেকর"], isFeatured: true, createdAt: "2026-11-11", deliveryDays: 4,
  },
  {
    slug: "hd-vase", name: "সিরামিক ফুলদানি", description: "হাতে আঁকা নকশার সিরামিক ফুলদানি, শোকেস ও টেবিলের জন্য।",
    categoryId: "home-decor", brandId: "nordic-home", price: 720, stock: 40, rating: 4.1, reviewsCount: 33,
    attributes: [["material", "উপাদান", "সিরামিক"], ["dimensions", "উচ্চতা", "২৫ সেমি", "সেমি"]],
    tags: ["ডেকর"], createdAt: "2026-05-22", deliveryDays: 4,
  },
  {
    slug: "kc-nonstick-pan", name: "নন-স্টিক ফ্রাইং প্যান", description: "PFOA-মুক্ত নন-স্টিক কোটিং, সমানভাবে তাপ ছড়ায়।",
    categoryId: "kitchen", brandId: "sunrise-kitchen", price: 1190, compareAtPrice: 1500, stock: 70, rating: 4.5, reviewsCount: 124,
    attributes: [["material", "উপাদান", "অ্যালুমিনিয়াম"], ["dimensions", "ব্যাস", "২৮ সেমি", "সেমি"]],
    variantOptions: [{ key: "size", label: "সাইজ", values: ["২৪ সেমি", "২৮ সেমি"] }],
    tags: ["রান্না"], isFeatured: true, createdAt: "2026-09-03", deliveryDays: 3,
  },
  {
    slug: "kc-knife-set", name: "স্টেইনলেস স্টিল ছুরি সেট", description: "৫ পিস শেফ ছুরি সেট, স্ট্যান্ড সহ।",
    categoryId: "kitchen", brandId: "sunrise-kitchen", price: 1890, compareAtPrice: 2400, stock: 35, rating: 4.6, reviewsCount: 79,
    attributes: [["material", "উপাদান", "স্টেইনলেস স্টিল"], ["warranty", "ওয়ারেন্টি", 12, "মাস"]],
    tags: ["কিচেন টুলস"], createdAt: "2026-08-02", deliveryDays: 3,
  },
  {
    slug: "bt-face-wash", name: "হারবাল ফেস ওয়াশ", description: "অ্যালোভেরা ও নিম সমৃদ্ধ, তেলমুক্ত ও ত্বক সতেজ রাখে।",
    categoryId: "beauty", brandId: "greenleaf", price: 320, compareAtPrice: 420, stock: 300, rating: 4.4, reviewsCount: 410,
    attributes: [["skinType", "ত্বকের ধরন", "তৈলাক্ত"], ["volume", "পরিমাণ", 100, "মিলি"]],
    tags: ["স্কিনকেয়ার"], isFeatured: true, createdAt: "2026-12-03", deliveryDays: 2,
  },
  {
    slug: "bt-lipstick", name: "ম্যাট লিপস্টিক", description: "দীর্ঘস্থায়ী ম্যাট ফিনিশ, নরম ও আরামদায়ক।",
    categoryId: "beauty", brandId: "greenleaf", price: 540, compareAtPrice: 690, stock: 110, rating: 4.2, reviewsCount: 156,
    attributes: [["volume", "পরিমাণ", 4, "গ্রাম"]],
    variantOptions: [{ key: "shade", label: "শেড", values: ["রেড", "নিউড", "প্লাম"] }],
    tags: ["মেকআপ"], createdAt: "2026-10-27", deliveryDays: 2,
  },
  {
    slug: "gr-basmati-rice", name: "প্রিমিয়াম বাসমতী চাল", description: "সুগন্ধি ও লম্বা দানার বাসমতী চাল, বিরিয়ানির জন্য উত্তম।",
    categoryId: "grocery", brandId: "bazarplus", price: 1350, compareAtPrice: 1500, stock: 250, rating: 4.7, reviewsCount: 502,
    attributes: [["weight", "ওজন", 5, "কেজি"]],
    tags: ["চাল"], isFeatured: true, createdAt: "2026-12-08", deliveryDays: 1,
  },
  {
    slug: "gr-honey", name: "খাঁটি সুন্দরবন মধু", description: "১০০% প্রাকৃতিক মধু, কোনো চিনি বা প্রিজারভেটিভ ছাড়া।",
    categoryId: "grocery", brandId: "greenleaf", price: 480, compareAtPrice: 600, stock: 180, rating: 4.8, reviewsCount: 638,
    attributes: [["weight", "ওজন", 500, "গ্রাম"]],
    tags: ["খাঁটি"], isFeatured: true, createdAt: "2026-11-28", deliveryDays: 1,
  },
  {
    slug: "sp-yoga-mat", name: "নন-স্লিপ যোগা ম্যাট", description: "৬ মিমি পুরু, টেকসই ও নন-স্লিপ যোগা ম্যাট, বহনের স্ট্র্যাপ সহ।",
    categoryId: "sports", brandId: "bazarplus", price: 1150, compareAtPrice: 1600, stock: 65, rating: 4.5, reviewsCount: 97,
    attributes: [["material", "উপাদান", "TPE"], ["dimensions", "দৈর্ঘ্য", "১৮৩ সেমি", "সেমি"]],
    variantOptions: [{ key: "color", label: "রং", values: ["বেগুনি", "সবুজ"] }],
    tags: ["যোগা"], isFeatured: true, createdAt: "2026-09-19", deliveryDays: 3,
  },
  {
    slug: "sp-water-bottle", name: "স্টেইনলেস স্টিল ওয়াটার বোতল", description: "১০০০ মিলি ডাবল-ওয়াল ইনসুলেটেড বোতল, ২৪ ঘণ্টা ঠান্ডা রাখে।",
    categoryId: "sports", brandId: "bazarplus", price: 760, compareAtPrice: 990, stock: 120, rating: 4.6, reviewsCount: 221,
    attributes: [["capacity", "ধারণক্ষমতা", 1000, "মিলি"]],
    variantOptions: [{ key: "color", label: "রং", values: ["কালো", "নীল", "সাদা"] }],
    tags: ["আউটডোর"], createdAt: "2026-10-09", deliveryDays: 2,
  },
  {
    slug: "bk-notebook-set", name: "A5 নোটবুক সেট (৩ পিস)", description: "ডট গ্রিড ও লাইনড পেজ, হার্ড কভার নোটবুক সেট।",
    categoryId: "books", brandId: "pagepro", price: 390, compareAtPrice: 520, stock: 210, rating: 4.3, reviewsCount: 74,
    attributes: [["pages", "পৃষ্ঠা", 192, "টি"]],
    tags: ["স্টেশনারি"], createdAt: "2026-08-21", deliveryDays: 2,
  },
  {
    slug: "bk-novel", name: "বাংলা উপন্যাস সংকলন", description: "বাংলা সাহিত্যের নির্বাচিত উপন্যাসের সংকলন, নতুন সংস্করণ।",
    categoryId: "books", brandId: "pagepro", price: 560, compareAtPrice: 700, stock: 90, rating: 4.9, reviewsCount: 289,
    attributes: [["author", "লেখক", "বিভিন্ন লেখক"], ["pages", "পৃষ্ঠা", 412, "টি"]],
    tags: ["সাহিত্য"], isFeatured: true, createdAt: "2026-07-07", deliveryDays: 2,
  },
  {
    slug: "bb-romper", name: "অর্গানিক কটন রোম্পার", description: "ত্বক-বান্ধব অর্গানিক কটন, শিশুদের জন্য নরম ও আরামদায়ক।",
    categoryId: "baby-kids", brandId: "little-steps", price: 620, compareAtPrice: 790, stock: 85, rating: 4.6, reviewsCount: 118,
    attributes: [["ageGroup", "বয়স", "০-৬ মাস"], ["material", "উপাদান", "অর্গানিক কটন"]],
    variantOptions: [{ key: "size", label: "সাইজ", values: ["০-৩ মাস", "৩-৬ মাস", "৬-১২ মাস"] }],
    tags: ["শিশু"], isFeatured: true, createdAt: "2026-11-15", deliveryDays: 3,
  },
  {
    slug: "gf-gift-box", name: "উপহার বক্স সেট", description: "মোমবাতি, চকলেট ও কার্ড সহ সাজানো উপহার বক্স।",
    categoryId: "gifts", brandId: "bazarplus", price: 1100, compareAtPrice: 1400, stock: 55, rating: 4.7, reviewsCount: 167,
    attributes: [["occasion", "উপলক্ষ", "জন্মদিন ও ঈদ"]],
    tags: ["উপহার"], isFeatured: true, createdAt: "2026-12-10", deliveryDays: 2,
  },
];

function toProduct(seed: Seed): Product {
  const images = [`/images/products/${seed.slug}.svg`];
  const attributes: ProductAttribute[] = (seed.attributes ?? []).map(([key, label, value, unit]) => ({
    key,
    label,
    value,
    ...(unit ? { unit } : {}),
  }));
  const variantOptions = seed.variantOptions ?? [];
  return {
    id: seed.slug,
    slug: seed.slug,
    name: seed.name,
    description: seed.description,
    categoryId: seed.categoryId,
    brandId: seed.brandId,
    brandName: BRANDS.find((b) => b.id === seed.brandId)?.name ?? "",
    images,
    price: seed.price,
    compareAtPrice: seed.compareAtPrice,
    stock: seed.stock,
    rating: seed.rating,
    reviewsCount: seed.reviewsCount,
    attributes,
    variantOptions,
    variants: buildVariants(variantOptions, seed.slug, seed.price, seed.stock),
    tags: seed.tags ?? [],
    isFeatured: seed.isFeatured ?? false,
    isActive: true,
    createdAt: seed.createdAt,
    deliveryDays: seed.deliveryDays ?? 3,
  };
}

export const PRODUCTS: Product[] = SEEDS.map(toProduct);
