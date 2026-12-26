import type { Metadata } from "next";
import { VerifyEmailView } from "@/components/auth/auth-views";

export const metadata: Metadata = { title: "ইমেইল যাচাই", description: "আপনার ইমেইল ঠিকানা যাচাই করুন।", robots: { index: false, follow: false } };

export default function VerifyEmailPage() {
  return <VerifyEmailView />;
}
