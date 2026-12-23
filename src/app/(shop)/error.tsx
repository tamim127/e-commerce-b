"use client";

import Link from "next/link";
import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { reportError } from "@/lib/monitoring";

export default function ShopError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    reportError(error, { boundary: "shop" });
  }, [error]);

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-20">
      <div role="alert" className="max-w-md text-center">
        <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-danger/10 text-danger">
          <AlertTriangle className="size-8" aria-hidden />
        </span>
        <h1 className="mt-6 text-2xl font-bold text-ink-900">কিছু একটা সমস্যা হয়েছে</h1>
        <p className="mt-3 text-ink-600">পাতাটি লোড করা যায়নি। আবার চেষ্টা করুন, অথবা কিছুক্ষণ পর ফিরে আসুন।</p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Button onClick={() => retry()} className="bg-brand-600 text-white hover:bg-brand-700">আবার চেষ্টা করুন</Button>
          <Button render={<Link href="/" />} variant="outline">হোমপেজে যান</Button>
        </div>
      </div>
    </main>
  );
}
