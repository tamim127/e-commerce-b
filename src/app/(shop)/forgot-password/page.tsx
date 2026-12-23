import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata: Metadata = { title: "পাসওয়ার্ড ভুলে গেছেন", description: "ইমেইল দিয়ে পাসওয়ার্ড রিসেটের অনুরোধ করুন।", robots: { index: false, follow: false }, };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="পাসওয়ার্ড রিসেট"
      subtitle="আপনার ইমেইল দিন, আমরা রিসেট করার নির্দেশনা পাঠাব।"
      footer={<Link href="/login" className="font-semibold text-brand-700 hover:underline">লগইন পাতায় ফিরুন</Link>}
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}
