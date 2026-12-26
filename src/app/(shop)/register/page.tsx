import type { Metadata } from "next";
import { RegisterView } from "@/components/auth/auth-views";

export const metadata: Metadata = { title: "রেজিস্টার", description: "নতুন অ্যাকাউন্ট তৈরি করে দ্রুত অর্ডার ও ঠিকানা সংরক্ষণ করুন।", robots: { index: false, follow: false }, };

export default function RegisterPage() {
  return <RegisterView />;
}
