import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { VerifyEmailStatus } from "@/components/auth/verify-email-status";

export const metadata: Metadata = { title: "ইমেইল যাচাই", description: "আপনার ইমেইল ঠিকানা যাচাই করুন।", robots: { index: false, follow: false } };

export default function VerifyEmailPage() {
  return (
    <AuthCard title="ইমেইল যাচাই" subtitle="আপনার অ্যাকাউন্টের ইমেইল ঠিকানা যাচাই করা হচ্ছে।">
      <Suspense fallback={null}>
        <VerifyEmailStatus />
      </Suspense>
    </AuthCard>
  );
}
