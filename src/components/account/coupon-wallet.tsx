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
import { toast } from "@/lib/toast";
import { errorMessage } from "@/services/backend.service";
import { useLocale } from "@/lib/i18n/use-locale";
import type { Locale } from "@/stores/locale-store";
import { countText, dateText, priceText } from "./locale-format";

type ViewState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "error"; message: string }
  | { status: "ready"; coupons: WalletCoupon[] };

function offerText(c: WalletCoupon, locale: Locale): string {
  if (c.type === "percent") return locale === "en" ? `${countText(c.value, "en")}% off` : `${c.value}% ছাড়`;
  if (c.type === "fixed") return locale === "en" ? `${priceText(c.value, "en")} off` : `${priceText(c.value, "bn")} ছাড়`;
  if (c.type === "free_shipping") return locale === "en" ? "Free delivery" : "ফ্রি ডেলিভারি";
  return c.title;
}

/** Feature #15: the coupons the customer can use, applicable ones first. The best one is applied at checkout. */
export function CouponWallet() {
  const { locale, pick } = useLocale();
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
        title={pick("কুপন তালিকা এখন দেখানো যাচ্ছে না", "Coupon list is unavailable right now")}
        description={pick("সুবিধাটি এখনো চালু হয়নি বা সাময়িকভাবে বন্ধ আছে। কার্টে কুপন কোড লিখেও ছাড় নিতে পারেন।", "This feature is not live yet or is paused for now. You can still enter a coupon code in your cart to get a discount.")}
      />
    );
  }
  if (state.coupons.length === 0) {
    return (
      <EmptyState
        icon={Ticket}
        title={pick("এখন কোনো কুপন নেই", "No coupons right now")}
        description={pick("নতুন অফার পেলে এখানে দেখা যাবে।", "New offers will appear here.")}
        action={
          <Button render={<Link href="/categories" />} variant="outline">
            {pick("কেনাকাটা করুন", "Shop now")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeading
        title={pick("আমার কুপন", "My coupons")}
        subtitle={pick("আপনার বর্তমান কার্ট অনুযায়ী প্রযোজ্য কুপন আগে দেখানো হয়েছে।", "Coupons that apply to your current cart are shown first.")}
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
                  {offerText(coupon, locale)}
                </p>
                <p className="text-xs text-ink-600">{coupon.title}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  void navigator.clipboard?.writeText(coupon.code).then(
                    () => toast(pick(`কপি হয়েছে: ${coupon.code}`, `Copied: ${coupon.code}`)),
                    () => toast.error(pick("কপি করা যায়নি", "Could not copy")),
                  );
                }}
              >
                {pick("কপি", "Copy")}
              </Button>
            </div>
            <dl className="mt-3 space-y-1 text-xs text-ink-600">
              {coupon.minSubtotal ? (
                <div>{pick("ন্যূনতম কেনাকাটা: ", "Minimum spend: ")}{priceText(coupon.minSubtotal, locale)}</div>
              ) : null}
              {coupon.maxDiscount ? (
                <div>{pick("সর্বোচ্চ ছাড়: ", "Maximum discount: ")}{priceText(coupon.maxDiscount, locale)}</div>
              ) : null}
              {coupon.endsAt ? (
                <div>{pick(`মেয়াদ: ${dateText(coupon.endsAt, "bn")} পর্যন্ত`, `Valid until ${dateText(coupon.endsAt, "en")}`)}</div>
              ) : null}
            </dl>
            <p
              className={`mt-3 text-sm font-medium ${coupon.applicable ? "text-brand-700" : "text-ink-500"}`}
            >
              {coupon.applicable
                ? coupon.estimatedDiscount > 0
                  ? pick(`এই কার্টে ছাড় হবে ${priceText(coupon.estimatedDiscount, "bn")}`, `Discount on this cart: ${priceText(coupon.estimatedDiscount, "en")}`)
                  : pick("এই কার্টে প্রযোজ্য", "Applies to this cart")
                : (coupon.reason ?? pick("এই কার্টে প্রযোজ্য নয়", "Does not apply to this cart"))}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}
