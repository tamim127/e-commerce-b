import type { Metadata } from "next";
import { ForgotPasswordView } from "@/components/auth/auth-views";

export const metadata: Metadata = { title: "পাসওয়ার্ড ভুলে গেছেন", description: "ইমেইল দিয়ে পাসওয়ার্ড রিসেটের অনুরোধ করুন।", robots: { index: false, follow: false }, };

export default function ForgotPasswordPage() {
  return <ForgotPasswordView />;
}
