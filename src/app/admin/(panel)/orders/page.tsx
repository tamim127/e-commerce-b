import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/admin/ui";
import { OrdersListScreen } from "@/components/admin/sales/orders-list-screen";

export const metadata: Metadata = { title: "অর্ডার" };

export default function AdminOrdersPage() {
  // useSearchParams (initial ?status= filter) needs a Suspense boundary.
  return (
    <Suspense fallback={<LoadingState />}>
      <OrdersListScreen />
    </Suspense>
  );
}
