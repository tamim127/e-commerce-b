import type { Review } from "@/types";
import { PRODUCTS } from "./products";

/*
 * Mock reviews: three per product, generated deterministically from the product
 * rating so the summary and the list stay consistent.
 */
const AUTHORS = [
  "রহিম উদ্দিন", "ফারজানা ইসলাম", "তানভীর আহমেদ", "মৌসুমী রহমান", "সাইফুল ইসলাম",
  "অনন্যা দাস", "মাহমুদ হাসান", "তাসনিম জাহান", "আরিফ চৌধুরী", "সুমাইয়া আক্তার",
];

const COMMENTS: Record<"high" | "mid" | "low", Array<{ title: string; text: string }>> = {
  high: [
    { title: "দারুণ মান", text: "দামের তুলনায় মান অনেক ভালো। প্যাকেজিংও যত্ন নিয়ে করা হয়েছিল।" },
    { title: "খুবই খুশি", text: "যেমন ছবিতে দেখেছিলাম ঠিক তেমনই পেয়েছি। আবার অর্ডার করব।" },
    { title: "সেরা কেনা", text: "দ্রুত ডেলিভারি পেয়েছি এবং পণ্যটি একদম নতুন অবস্থায় ছিল।" },
  ],
  mid: [
    { title: "ভালো, তবে কিছু বিষয় উন্নত হতে পারে", text: "মোটামুটি ভালো। ব্যবহার করে দেখছি, দীর্ঘমেয়াদে কেমন থাকে সেটা পরে জানাব।" },
    { title: "ঠিক আছে", text: "প্রত্যাশা অনুযায়ী। দাম আরেকটু কম হলে আরও ভালো লাগত।" },
    { title: "মোটামুটি", text: "কাজ চলার মতো। সাইজ বা রঙ নির্বাচনে সতর্ক থাকবেন।" },
  ],
  low: [
    { title: "হতাশ হয়েছি", text: "আশা করেছিলাম আরও ভালো হবে। ফেরত দেওয়ার বিষয়ে সাপোর্ট টিম সহায়তা করেছে।" },
  ],
};

function tierFor(rating: number): "high" | "mid" | "low" {
  if (rating >= 4.5) return "high";
  if (rating >= 3.5) return "mid";
  return "low";
}

export const REVIEWS: Review[] = PRODUCTS.flatMap((product, productIndex) => {
  const offsets = [0.4, -0.6, 0.1];
  return offsets.map((offset, i) => {
    const rating = Math.max(1, Math.min(5, Math.round(product.rating + offset)));
    const pool = COMMENTS[tierFor(rating)];
    const copy = pool[(productIndex + i) % pool.length];
    const day = String(((productIndex * 3 + i) % 27) + 1).padStart(2, "0");
    return {
      id: `${product.id}-r${i + 1}`,
      productId: product.id,
      authorName: AUTHORS[(productIndex + i * 3) % AUTHORS.length],
      rating,
      title: copy.title,
      comment: copy.text,
      createdAt: `${product.createdAt.slice(0, 8)}${day}`,
      verifiedPurchase: i !== 2,
    };
  });
});
