import type { Metadata } from "next";
import { NewsletterConfirmView } from "@/components/auth/auth-views";

export const metadata: Metadata = { title: "নিউজলেটার নিশ্চিতকরণ", description: "নিউজলেটার সাবস্ক্রিপশন নিশ্চিত করুন।", robots: { index: false, follow: false } };

export default function NewsletterConfirmPage() {
  return <NewsletterConfirmView />;
}
