import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { AuthCard } from "@/components/auth/auth-card";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = { title: "লগইন", description: "আপনার অ্যাকাউন্টে প্রবেশ করে অর্ডার ও উইশলিস্ট দেখুন।", robots: { index: false, follow: false }, };

export default function LoginPage() {
  return (
    <AuthCard
      title="স্বাগতম, আবার"
      subtitle="আপনার অর্ডার ও উইশলিস্ট দেখতে লগইন করুন।"
      footer={<>নতুন গ্রাহক? <Link href="/register" className="font-semibold text-brand-700 hover:underline">অ্যাকাউন্ট তৈরি করুন</Link></>}
    >
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
