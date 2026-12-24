"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { FormError } from "@/components/forms/form-error";
import { SectionHeading } from "@/components/shared/section-heading";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { isAbortError } from "@/lib/api/client";
import { couponWalletApi, type WalletCoupon } from "@/lib/api/features-a08";
import { formatDateBn } from "@/lib/date";
import { formatPrice } from "@/lib/format";
import { toast } from "@/lib/toast";
import { errorMessage } from "@/services/backend.service";

type ViewState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "error"; message: string }
  | { status: "ready"; coupons: WalletCoupon[] };

function offerText(c: WalletCoupon): string {
  if (c.type === "percent") return `${c.value}% ছাড়`;
  if (c.type === "fixed") return `${formatPrice(c.value)} ছাড়`;
  if (c.type === "free_shipping") return "ফ্রি ডেলিভারি";
  return c.title;
}

/** Feature #15: the coupons the customer can use, applicable ones first. The best one is applied at checkout. */
export function CouponWallet() {
  const ready = useAuthReady();
  const [state, setState] = useState<ViewState>({ status: "loading" });

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    couponWalletApi
      .list({ signal: controller.signal })
      .then((coupons) =>
        setState(
          coupons === null
            ? { status: "unavailable" }
            : { status: "ready", coupons },
        ),
      )
      .catch((error: unknown) => {
        if (!isAbortError(error))
          setState({ status: "error", message: errorMessage(error) });
      });
    return () => controller.abort();
  }, [ready]);

  if (state.status === "loading") return <LoadingSkeleton className="h-64" />;
  if (state.status === "error") return <FormError message={state.message} />;
  if (state.status === "unavailable") {
    return (
      <EmptyState
        title="কুপন তালিকা এখন দেখানো যাচ্ছে না"
        description="সুবিধাটি এখনো চালু হয়নি বা সাময়িকভাবে বন্ধ আছে। কার্টে কুপন কোড লিখেও ছাড় নিতে পারেন।"
      />
    );
  }
  if (state.coupons.length === 0) {
    return (
      <EmptyState
        icon={Ticket}
        title="এখন কোনো কুপন নেই"
        description="নতুন অফার পেলে এখানে দেখা যাবে।"
        action={
          <Button render={<Link href="/categories" />} variant="outline">
            কেনাকাটা করুন
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeading
        title="আমার কুপন"
        subtitle="আপনার বর্তমান কার্ট অনুযায়ী প্রযোজ্য কুপন আগে দেখানো হয়েছে।"
      />
      <ul className="grid gap-4 sm:grid-cols-2">
        {state.coupons.map((coupon) => (
          <li
            key={coupon.code}
            className={`rounded-2xl glass p-5 ${coupon.applicable ? "" : "opacity-75"}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-lg font-bold text-brand-800">
                  {coupon.code}
                </p>
                <p className="text-sm font-semibold text-ink-900">
                  {offerText(coupon)}
                </p>
                <p className="text-xs text-ink-600">{coupon.title}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(coupon.code).then(
                    () => toast(`কপি হয়েছে: ${coupon.code}`),
                    () => toast.error("কপি করা যায়নি"),
                  );
                }}
              >
                কপি
              </Button>
            </div>
            <dl className="mt-3 space-y-1 text-xs text-ink-600">
              {coupon.minSubtotal ? (
                <div>ন্যূনতম কেনাকাটা: {formatPrice(coupon.minSubtotal)}</div>
              ) : null}
              {coupon.maxDiscount ? (
                <div>সর্বোচ্চ ছাড়: {formatPrice(coupon.maxDiscount)}</div>
              ) : null}
              {coupon.endsAt ? (
                <div>মেয়াদ: {formatDateBn(coupon.endsAt)} পর্যন্ত</div>
              ) : null}
            </dl>
            <p
              className={`mt-3 text-sm font-medium ${coupon.applicable ? "text-brand-700" : "text-ink-500"}`}
            >
              {coupon.applicable
                ? coupon.estimatedDiscount > 0
                  ? `এই কার্টে ছাড় হবে ${formatPrice(coupon.estimatedDiscount)}`
                  : "এই কার্টে প্রযোজ্য"
                : (coupon.reason ?? "এই কার্টে প্রযোজ্য নয়")}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
