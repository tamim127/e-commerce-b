import type { Metadata } from "next";
import { SITE_CONFIG } from "@/config/site";
import { getSiteInfo } from "@/services/content.service";
import { AboutView } from "./about-view";

export const metadata: Metadata = {
  title: "আমাদের সম্পর্কে",
  description: `${SITE_CONFIG.name} — বাংলাদেশের বহু-ক্যাটাগরির অনলাইন বাজার। আমাদের লক্ষ্য, মূল্যবোধ ও যাত্রা সম্পর্কে জানুন।`,
};

export default async function AboutPage() {
  // Owner-approved figures only (admin settings in production); none are shown until they exist.
  const { stats } = await getSiteInfo();
  return <AboutView stats={stats} />;
}
