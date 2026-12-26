import type { Metadata } from "next";
import { ResetPasswordView } from "@/components/auth/auth-views";

export const metadata: Metadata = { title: "নতুন পাসওয়ার্ড", description: "রিসেট লিংক দিয়ে নতুন পাসওয়ার্ড নির্ধারণ করুন।", robots: { index: false, follow: false } };

export default function ResetPasswordPage() {
  return <ResetPasswordView />;
}
