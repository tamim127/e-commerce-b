import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = { title: "রেজিস্টার", description: "নতুন অ্যাকাউন্ট তৈরি করে দ্রুত অর্ডার ও ঠিকানা সংরক্ষণ করুন।", robots: { index: false, follow: false }, };

export default function RegisterPage() {
  return (
    <AuthCard
      title="অ্যাকাউন্ট তৈরি করুন"
      subtitle="দ্রুত চেকআউট, অর্ডার ট্র্যাকিং ও বিশেষ অফার পেতে যুক্ত হন।"
      footer={<>আগে থেকেই অ্যাকাউন্ট আছে? <Link href="/login" className="font-semibold text-brand-700 hover:underline">লগইন করুন</Link></>}
    >
      <RegisterForm />
    </AuthCard>
  );
}
