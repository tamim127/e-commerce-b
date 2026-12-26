import type { Metadata } from "next";
import { ProductFormScreen } from "@/components/admin/catalog/product-form-screen";

export const metadata: Metadata = { title: "পণ্য সম্পাদনা" };

/** The client screen reads the id with useParams() and loads the product from the API. */
export default function AdminEditProductPage() {
  return <ProductFormScreen mode="edit" />;
}
