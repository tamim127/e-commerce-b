import type { Metadata } from "next";
import { AccountDashboard } from "@/components/account/account-pages";

export const metadata: Metadata = { title: "আমার অ্যাকাউন্ট" };

export default function AccountPage() {
  return <AccountDashboard />;
}

// Account data lives in the browser (persisted stores), so the first paint is a client-side render.
export const instant = false;
