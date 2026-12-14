import type { Metadata } from "next";
import { AccountDashboard } from "@/components/account/account-pages";

export const metadata: Metadata = { title: "আমার অ্যাকাউন্ট" };

export default function AccountPage() {
  return <AccountDashboard />;
}
