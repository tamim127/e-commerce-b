import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/reset-password-form";

export const metadata: Metadata = { title: "নতুন পাসওয়ার্ড", description: "রিসেট লিংক দিয়ে নতুন পাসওয়ার্ড নির্ধারণ করুন।", robots: { index: false, follow: false } };

export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="নতুন পাসওয়ার্ড দিন"
      subtitle="আপনার অ্যাকাউন্টের জন্য একটি নতুন পাসওয়ার্ড নির্ধারণ করুন।"
      footer={<Link href="/login" className="font-semibold text-brand-700 hover:underline">লগইন পাতায় ফিরুন</Link>}
    >
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}
