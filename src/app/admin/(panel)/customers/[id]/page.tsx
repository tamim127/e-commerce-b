import type { Metadata } from "next";
import { CustomerDetailScreen } from "@/components/admin/sales/customers-screens";

export const metadata: Metadata = { title: "গ্রাহকের বিবরণ" };

export default function AdminCustomerDetailPage() {
  return <CustomerDetailScreen />;
}
