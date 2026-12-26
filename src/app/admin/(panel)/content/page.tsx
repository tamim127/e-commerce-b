import type { Metadata } from "next";
import { Suspense } from "react";
import { ContentScreen } from "@/components/admin/screens/content-screen";
import { LoadingState } from "@/components/admin/ui";

export const metadata: Metadata = { title: "কনটেন্ট" };

export default function Page() {
  // useSearchParams (?tab=) needs a Suspense boundary with Cache Components.
  return (
    <Suspense fallback={<LoadingState />}>
      <ContentScreen />
    </Suspense>
  );
}
