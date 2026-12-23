import type { Metadata } from "next";
import { OrderDetailScreen } from "@/components/admin/sales/order-detail-screen";

export const metadata: Metadata = { title: "অর্ডারের বিবরণ" };

export default function AdminOrderDetailPage() {
  return <OrderDetailScreen />;
}
