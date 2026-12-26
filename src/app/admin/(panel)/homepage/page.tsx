import type { Metadata } from "next";
import { HomepageBuilderScreen } from "@/components/admin/screens/homepage-builder";

export const metadata: Metadata = { title: "হোমপেজ বিল্ডার" };

export default function Page() {
  return <HomepageBuilderScreen />;
}
