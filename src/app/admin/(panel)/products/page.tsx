import type { Metadata } from "next";
import { ProductsListScreen } from "@/components/admin/catalog/products-list-screen";

export const metadata: Metadata = { title: "পণ্য" };

export default function AdminProductsPage() {
  return <ProductsListScreen />;
}
