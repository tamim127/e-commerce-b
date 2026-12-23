import type { Metadata } from "next";
import { Suspense } from "react";
import { InventoryScreen } from "@/components/admin/catalog/inventory-screen";
import { LoadingState } from "@/components/admin/ui";

export const metadata: Metadata = { title: "ইনভেন্টরি" };

export default function AdminInventoryPage() {
  // useSearchParams (?productId=) needs a Suspense boundary with Cache Components.
  return (
    <Suspense fallback={<LoadingState />}>
      <InventoryScreen />
    </Suspense>
  );
}
