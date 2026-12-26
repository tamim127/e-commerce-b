import type { Metadata } from "next";
import { LoginView } from "@/components/auth/auth-views";

export const metadata: Metadata = { title: "লগইন", description: "আপনার অ্যাকাউন্টে প্রবেশ করে অর্ডার ও উইশলিস্ট দেখুন।", robots: { index: false, follow: false }, };

export default function LoginPage() {
  return <LoginView />;
}
