import type { Metadata } from "next";
import { ProductFormScreen } from "@/components/admin/catalog/product-form-screen";

export const metadata: Metadata = { title: "নতুন পণ্য" };

export default function AdminNewProductPage() {
  return <ProductFormScreen mode="create" />;
}
