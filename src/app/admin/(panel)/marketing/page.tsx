import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadingState } from "@/components/admin/ui";
import { MarketingScreen } from "@/components/admin/sales/marketing-screen";

export const metadata: Metadata = { title: "মার্কেটিং" };

export default function AdminMarketingPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <MarketingScreen />
    </Suspense>
  );
}
