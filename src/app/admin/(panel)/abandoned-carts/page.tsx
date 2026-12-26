import type { Metadata } from "next";
import { AbandonedCartsScreen } from "@/components/admin/sales/abandoned-carts-screen";

export const metadata: Metadata = { title: "পরিত্যক্ত কার্ট" };

export default function AdminAbandonedCartsPage() {
  return <AbandonedCartsScreen />;
}
