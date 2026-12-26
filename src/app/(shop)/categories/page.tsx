import type { Metadata } from "next";
import { getAllCategories, getProductsByCategory, getTopCategories } from "@/services/catalog.service";
import { CategoriesView } from "./categories-view";

export const metadata: Metadata = {
  title: "সব ক্যাটাগরি",
  description: "ফ্যাশন, ইলেকট্রনিকস, হোম লিভিং, গ্রোসারি ও আরও সব ক্যাটাগরির পণ্য এক জায়গায় দেখুন।",
};

export default async function CategoriesPage() {
  const [top, all] = await Promise.all([getTopCategories(), getAllCategories()]);
  const counts = await Promise.all(top.map(async (c) => (await getProductsByCategory(c.id)).length));

  return <CategoriesView top={top} all={all} counts={counts} />;
}
