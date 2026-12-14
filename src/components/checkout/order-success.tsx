"use client";

import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { formatPrice } from "@/lib/format";
import { PAYMENT_OPTIONS } from "@/lib/checkout";
import { useOrdersStore } from "@/stores/orders-store";

export function OrderSuccess({ orderNumber }: { orderNumber: string | null }) {
  const hydrated = useIsHydrated();
  const order = useOrdersStore((s) => s.orders.find((o) => o.orderNumber === orderNumber));

  if (!hydrated) return <LoadingSkeleton className="h-96" />;
  if (!order) {
    return (
      <EmptyState
        title="অর্ডারটি পাওয়া যায়নি"
        description="অর্ডার নম্বরটি সঠিক কিনা দেখুন, অথবা অর্ডার ট্র্যাক করুন।"
        action={<Button render={<Link href="/track-order" />} className="bg-brand-600 text-white hover:bg-brand-700">অর্ডার ট্র্যাক করুন</Button>}
      />
    );
  }

  const payment = PAYMENT_OPTIONS.find((p) => p.value === order.paymentMethod)?.label ?? order.paymentMethod;

  return (
    <div className="mx-auto max-w-2xl rounded-3xl border border-ink-100 bg-white p-6 text-center shadow-card sm:p-10">
      <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <CheckCircle2 className="size-9" aria-hidden />
      </span>
      <h2 className="mt-5 text-2xl font-bold text-ink-900">আপনার অর্ডার গ্রহণ করা হয়েছে</h2>
      <p className="mt-2 text-sm text-ink-600">অর্ডার নম্বর <span className="font-mono font-semibold text-ink-900">{order.orderNumber}</span></p>

      <dl className="mt-6 grid gap-3 rounded-2xl bg-ink-50 p-5 text-left text-sm sm:grid-cols-2">
        <div><dt className="text-ink-500">পণ্যের সংখ্যা</dt><dd className="font-semibold">{order.items.reduce((s, i) => s + i.quantity, 0)} টি</dd></div>
        <div><dt className="text-ink-500">মোট পরিশোধযোগ্য</dt><dd className="font-semibold">{formatPrice(order.total)}</dd></div>
        <div><dt className="text-ink-500">পেমেন্ট</dt><dd className="font-semibold">{payment}</dd></div>
        <div><dt className="text-ink-500">ডেলিভারি ঠিকানা</dt><dd className="font-semibold">{order.shippingAddress.upazila}, {order.shippingAddress.district}</dd></div>
      </dl>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button render={<Link href={`/account/orders/${order.id}`} />} className="bg-brand-600 text-white hover:bg-brand-700">অর্ডারের বিবরণ দেখুন</Button>
        <Button render={<Link href="/categories" />} variant="outline">কেনাকাটা চালিয়ে যান</Button>
      </div>
    </div>
  );
}
