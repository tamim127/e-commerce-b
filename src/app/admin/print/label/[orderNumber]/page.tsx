import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderPrintScreen } from "@/components/admin/print/order-print";
import { LoadingState } from "@/components/admin/ui";

export const metadata: Metadata = { title: "ডেলিভারি লেবেল প্রিন্ট" };

export default function AdminDeliveryLabelPrintPage() {
  // useParams needs a Suspense boundary with Cache Components.
  return (
    <Suspense fallback={<LoadingState />}>
      <OrderPrintScreen kind="label" />
    </Suspense>
  );
}
