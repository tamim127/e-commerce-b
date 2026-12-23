import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { NewsletterConfirm } from "@/components/contact/newsletter-confirm";

export const metadata: Metadata = { title: "নিউজলেটার নিশ্চিতকরণ", description: "নিউজলেটার সাবস্ক্রিপশন নিশ্চিত করুন।", robots: { index: false, follow: false } };

export default function NewsletterConfirmPage() {
  return (
    <AuthCard title="নিউজলেটার" subtitle="আপনার সাবস্ক্রিপশন নিশ্চিত করা হচ্ছে।">
      <Suspense fallback={null}>
        <NewsletterConfirm />
      </Suspense>
    </AuthCard>
  );
}
