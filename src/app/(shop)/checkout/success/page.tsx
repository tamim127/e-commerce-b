import type { Metadata } from "next";
import { Suspense } from "react";
import { OrderSuccessFromParams } from "@/components/checkout/order-success-params";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";

export const metadata: Metadata = {
  title: "অর্ডার নিশ্চিত হয়েছে",
  description: "আপনার অর্ডারের সারসংক্ষেপ।",
  robots: { index: false, follow: false },
};

export default function CheckoutSuccessPage() {
  return (
    <main className="container-page flex-1 py-10">
      <Suspense fallback={<LoadingSkeleton className="h-96" />}>
        <OrderSuccessFromParams />
      </Suspense>
    </main>
  );
}
