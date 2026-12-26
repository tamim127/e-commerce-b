import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountShell } from "@/components/account/account-shell";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";

export const metadata: Metadata = {
  title: "আমার অ্যাকাউন্ট",
  description: "আপনার অর্ডার, প্রোফাইল ও ঠিকানা ম্যানেজ করুন।",
  robots: { index: false, follow: false },
};

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="container-page flex-1 py-8">
      <Suspense fallback={<LoadingSkeleton className="h-96" />}>
        <AccountShell>{children}</AccountShell>
      </Suspense>
    </main>
  );
}
