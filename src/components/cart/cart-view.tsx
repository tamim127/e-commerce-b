"use client";

import Link from "next/link";
import { ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useConfirmClick } from "@/hooks/use-confirm-click";
import { useEffect } from "react";
import { FormError } from "@/components/forms/form-error";
import { serverCartTotals } from "@/lib/api/cart-view";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { computeTotals, resolveCartLines, type CartTotals, type ResolvedLine } from "@/lib/cart";
import { useFeatureSettings } from "@/components/conversion/use-feature-settings";
import { formatCount } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { useCartStore } from "@/stores/cart-store";
import type { Product } from "@/types";
import { CartLineItem } from "./cart-line-item";
import { CartSummary } from "./cart-summary";
import { IS_DEMO } from "@/config/app-mode";
import { CouponForm } from "./coupon-form";

export function CartView({ products }: { products: Product[] }) {
  const hydrated = useIsHydrated();
  const { locale, pick } = useLocale();
  const fmtCount = (n: number) => (locale === "en" ? new Intl.NumberFormat("en-IN").format(n) : formatCount(n));
  const { settings: featureSettings } = useFeatureSettings();
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const clear = useCartStore((s) => s.clear);
  const server = useCartStore((s) => s.server);
  const syncError = useCartStore((s) => s.syncError);
  const refreshFromServer = useCartStore((s) => s.refreshFromServer);
  // Production: re-read the server cart on every visit so prices and stock are current.
  useEffect(() => {
    if (!IS_DEMO) void refreshFromServer();
  }, [refreshFromServer]);
  const clearConfirm = useConfirmClick(() => {
    clear();
    toast(pick("কার্ট খালি করা হয়েছে", "Cart cleared"));
  });

  if (!hydrated || (!IS_DEMO && !server && !syncError)) {
    return (
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]" aria-busy="true">
        <LoadingSkeleton className="h-96" />
        <LoadingSkeleton className="h-96" />
      </div>
    );
  }

  if (!IS_DEMO && !server) {
    return (
      <div className="space-y-3">
        <FormError message={syncError ?? undefined} />
        <Button variant="outline" onClick={() => void refreshFromServer()}>{pick("আবার চেষ্টা করুন", "Try again")}</Button>
      </div>
    );
  }

  // Production: lines, prices, stock and totals come from the server cart; demo resolves them from the catalogue.
  const lines: ResolvedLine[] = server ? server.lines : resolveCartLines(items, products);
  if (lines.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title={pick("আপনার কার্ট খালি", "Your cart is empty")}
        description={pick("পছন্দের পণ্য কার্টে যোগ করে এখানে দেখুন।", "Add the products you like to your cart and see them here.")}
        action={
          <Button render={<Link href="/categories" />} className="bg-brand-600 text-white hover:bg-brand-700">
            {pick("কেনাকাটা শুরু করুন", "Start shopping")}
          </Button>
        }
      />
    );
  }

  const totals: CartTotals = server ? serverCartTotals(server) : computeTotals(lines, couponCode, new Date(), featureSettings.freeDeliveryThreshold);
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-labelledby="cart-items-title" className="min-w-0">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="cart-items-title" className="text-lg font-bold text-ink-900">
            {pick("কার্টের পণ্য", "Cart items")} <span className="font-normal text-ink-500">({locale === "en" ? fmtCount(itemCount) : `${formatCount(itemCount)}টি`})</span>
          </h2>
          <button
            type="button"
            onClick={clearConfirm.onClick}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 transition hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden /> {clearConfirm.armed ? pick("নিশ্চিত? আবার চাপুন", "Sure? Tap again") : pick("সব মুছুন", "Clear all")}
          </button>
        </div>
        <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl glass ">
          {lines.map((line) => (
            <CartLineItem key={line.lineId} line={line} />
          ))}
        </ul>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-40">
        <CartSummary totals={totals} deliveryAtCheckout={!IS_DEMO} blocked={Boolean(server?.hasIssues)} />
        {server?.hasIssues ? (
          <p className="rounded-xl bg-promo-50 px-4 py-3 text-sm text-promo-700" role="status">{pick("কিছু পণ্যের স্টক বা অপশনে সমস্যা আছে। সমস্যাযুক্ত পণ্য সরিয়ে বা পরিমাণ ঠিক করে চেকআউট করুন।", "Some items have a stock or option problem. Remove them or fix the quantities before checkout.")}</p>
        ) : null}
        <CouponForm subtotal={totals.subtotal} appliedCoupon={totals.appliedCoupon} />
        {totals.couponError ? (
          <p className="rounded-xl bg-promo-50 px-4 py-3 text-sm text-promo-700" role="status">
            {totals.couponError}
            {pick("। কুপনটি সরিয়ে নিন বা অন্য কোড ব্যবহার করুন।", ". Remove the coupon or use another code.")}
          </p>
        ) : null}
      </aside>
    </div>
  );
}
