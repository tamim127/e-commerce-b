import type { Metadata } from "next";
import { OverviewScreen } from "@/components/admin/screens/overview-screen";

export const metadata: Metadata = { title: "ড্যাশবোর্ড" };

export default function AdminOverviewPage() {
  return <OverviewScreen />;
}
