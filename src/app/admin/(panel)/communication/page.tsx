import type { Metadata } from "next";
import { Suspense } from "react";
import { CommunicationScreen } from "@/components/admin/screens/communication-screen";

export const metadata: Metadata = { title: "যোগাযোগ" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CommunicationScreen />
    </Suspense>
  );
}
