import type { Metadata } from "next";
import { AccountDashboard } from "@/components/account/account-pages";

export const metadata: Metadata = { title: "আমার অ্যাকাউন্ট", description: "আপনার অ্যাকাউন্টের সারসংক্ষেপ: সাম্প্রতিক অর্ডার, সংরক্ষিত ঠিকানা ও প্রোফাইল।" };

export default function AccountPage() {
  return <AccountDashboard />;
}

// Account data lives in the browser (persisted stores), so the first paint is a client-side render.
export const instant = false;
