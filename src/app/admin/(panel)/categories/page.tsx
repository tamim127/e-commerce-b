import type { Metadata } from "next";
import { CategoriesScreen } from "@/components/admin/catalog/categories-screen";

export const metadata: Metadata = { title: "ক্যাটাগরি" };

export default function AdminCategoriesPage() {
  return <CategoriesScreen />;
}
