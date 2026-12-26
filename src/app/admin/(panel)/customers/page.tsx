import type { Metadata } from "next";
import { CustomersListScreen } from "@/components/admin/sales/customers-screens";

export const metadata: Metadata = { title: "গ্রাহক" };

export default function AdminCustomersPage() {
  return <CustomersListScreen />;
}
