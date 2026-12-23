import type { Metadata } from "next";
import { ContentScreen } from "@/components/admin/screens/content-screen";

export const metadata: Metadata = { title: "কনটেন্ট" };

export default function Page() {
  return <ContentScreen />;
}
