import type { Metadata } from "next";
import { BrandsScreen } from "@/components/admin/catalog/brands-screen";

export const metadata: Metadata = { title: "ব্র্যান্ড" };

export default function AdminBrandsPage() {
  return <BrandsScreen />;
}
