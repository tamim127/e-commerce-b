"use client";

import Link from "next/link";
import { ShoppingBag, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { computeTotals, resolveCartLines } from "@/lib/cart";
import { formatCount } from "@/lib/format";
import { useCartStore } from "@/stores/cart-store";
import type { Product } from "@/types";
import { CartLineItem } from "./cart-line-item";
import { CartSummary } from "./cart-summary";
import { CouponForm } from "./coupon-form";

export function CartView({ products }: { products: Product[] }) {
  const hydrated = useIsHydrated();
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const clear = useCartStore((s) => s.clear);

  if (!hydrated) {
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]" aria-busy="true">
        <LoadingSkeleton className="h-96" />
        <LoadingSkeleton className="h-96" />
      </div>
    );
  }

  const lines = resolveCartLines(items, products);
  if (lines.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="আপনার কার্ট খালি"
        description="পছন্দের পণ্য কার্টে যোগ করে এখানে দেখুন।"
        action={
          <Button render={<Link href="/categories" />} className="bg-brand-600 text-white hover:bg-brand-700">
            কেনাকাটা শুরু করুন
          </Button>
        }
      />
    );
  }

  const totals = computeTotals(lines, couponCode, new Date());
  const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section aria-labelledby="cart-items-title" className="min-w-0">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="cart-items-title" className="text-lg font-bold text-ink-900">
            কার্টের পণ্য <span className="font-normal text-ink-500">({formatCount(itemCount)}টি)</span>
          </h2>
          <button
            type="button"
            onClick={() => {
              clear();
              toast("কার্ট খালি করা হয়েছে");
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-600 transition hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden /> সব মুছুন
          </button>
        </div>
        <ul className="divide-y divide-ink-100 overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-card">
          {lines.map((line) => (
            <CartLineItem key={line.lineId} line={line} />
          ))}
        </ul>
      </section>

      <aside className="space-y-4 lg:sticky lg:top-40">
        <CartSummary totals={totals} />
        <CouponForm subtotal={totals.subtotal} appliedCoupon={totals.appliedCoupon} />
        {totals.couponError ? (
          <p className="rounded-xl bg-promo-50 px-4 py-3 text-sm text-promo-700" role="status">
            {totals.couponError}। কুপনটি সরিয়ে নিন বা অন্য কোড ব্যবহার করুন।
          </p>
        ) : null}
      </aside>
    </div>
  );
}
