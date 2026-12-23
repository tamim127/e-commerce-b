"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { FormError } from "@/components/forms/form-error";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { IS_DEMO } from "@/config/app-mode";
import { isAbortError } from "@/lib/api/client";
import { formatCount, formatPrice } from "@/lib/format";
import { PAYMENT_OPTIONS } from "@/lib/checkout";
import { errorMessage } from "@/services/backend.service";
import { loadPaymentStatus, loadPlacedOrder } from "@/services/checkout.service";
import { useAuthStore } from "@/stores/auth-store";
import { useOrdersStore } from "@/stores/orders-store";
import type { Order, PaymentStatus } from "@/types";

const PAYMENT_STATUS_TEXT: Record<PaymentStatus, string> = {
  pending: "পেমেন্ট অপেক্ষমাণ",
  authorized: "পেমেন্ট অনুমোদিত",
  paid: "পেমেন্ট সম্পন্ন",
  failed: "পেমেন্ট ব্যর্থ হয়েছে",
  refunded: "টাকা ফেরত দেওয়া হয়েছে",
  partially_refunded: "আংশিক টাকা ফেরত",
  cancelled: "পেমেন্ট বাতিল",
};

const POLL_MS = 3000;
const POLL_LIMIT = 20; // about one minute

/**
 * Production: the order is read from the API (own order, or the guest order via the access token kept in
 * sessionStorage) and the payment state from `GET /orders/:n/payment-status` only. Query parameters a payment
 * provider appends to the return URL are ignored: "paid" is never inferred from the URL.
 */
function useServerOrder(orderNumber: string | null) {
  const ready = useAuthReady();
  const signedIn = useAuthStore((s) => s.status === "authenticated");
  const [state, setState] = useState<{ order: Order | null | undefined; payment?: PaymentStatus; error: string | null }>({ order: undefined, error: null });

  useEffect(() => {
    if (IS_DEMO || !ready || !orderNumber) return;
    const controller = new AbortController();
    let timer: number | undefined;
    let polls = 0;
    const pollPayment = async (order: Order) => {
      try {
        const payment = await loadPaymentStatus(order.orderNumber, controller.signal);
        setState((prev) => ({ ...prev, payment }));
        const online = order.paymentMethod !== "cod";
        if (online && (payment === "pending" || payment === "authorized") && ++polls < POLL_LIMIT) {
          timer = window.setTimeout(() => void pollPayment(order), POLL_MS);
        }
      } catch (error) {
        if (!isAbortError(error)) console.error("[checkout] payment status unavailable:", error);
      }
    };
    loadPlacedOrder(orderNumber, signedIn, controller.signal)
      .then((order) => {
        setState({ order, payment: order?.paymentStatus, error: null });
        if (order) void pollPayment(order);
      })
      .catch((error: unknown) => {
        if (!isAbortError(error)) setState({ order: undefined, error: errorMessage(error) });
      });
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [orderNumber, ready, signedIn]);

  return orderNumber ? state : { order: null, error: null };
}

export function OrderSuccess({ orderNumber }: { orderNumber: string | null }) {
  const hydrated = useIsHydrated();
  const localOrder = useOrdersStore((s) => s.orders.find((o) => o.orderNumber === orderNumber));
  const remote = useServerOrder(orderNumber);
  const order = IS_DEMO ? localOrder : remote.order;

  if (!IS_DEMO && remote.error) return <FormError message={remote.error} />;
  if (!hydrated || (!IS_DEMO && order === undefined)) return <LoadingSkeleton className="h-96" />;
  if (!order) {
    return (
      <EmptyState
        headingLevel={1}
        title="অর্ডারটি পাওয়া যায়নি"
        description="অর্ডার নম্বরটি সঠিক কিনা দেখুন, অথবা অর্ডার ট্র্যাক করুন।"
        action={<Button render={<Link href="/track-order" />} className="bg-brand-600 text-white hover:bg-brand-700">অর্ডার ট্র্যাক করুন</Button>}
      />
    );
  }

  const payment = order.paymentMethodLabel ?? PAYMENT_OPTIONS.find((p) => p.value === order.paymentMethod)?.label ?? order.paymentMethod;
  const paymentState = IS_DEMO ? undefined : remote.payment;
  // Guests have no account page; they follow the order through tracking.
  const detailsHref = IS_DEMO || order.customerId ? `/account/orders/${encodeURIComponent(order.orderNumber)}` : "/track-order";

  return (
    <div className="mx-auto max-w-2xl rounded-3xl glass p-6 text-center sm:p-10">
      <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <CheckCircle2 className="size-9" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-bold text-ink-900">আপনার অর্ডার গ্রহণ করা হয়েছে</h1>
      <p className="mt-2 text-sm text-ink-600">অর্ডার নম্বর <span className="font-mono font-semibold text-ink-900">{order.orderNumber}</span></p>

      <dl className="mt-6 grid gap-3 rounded-2xl bg-white/50 p-5 text-left text-sm sm:grid-cols-2">
        <div><dt className="text-ink-500">পণ্যের সংখ্যা</dt><dd className="font-semibold">{formatCount(order.items.reduce((s, i) => s + i.quantity, 0))} টি</dd></div>
        <div><dt className="text-ink-500">মোট পরিশোধযোগ্য</dt><dd className="font-semibold">{formatPrice(order.total)}</dd></div>
        <div>
          <dt className="text-ink-500">পেমেন্ট</dt>
          <dd className="font-semibold">{payment}</dd>
          {paymentState && order.paymentMethod !== "cod" ? <dd className="text-xs text-ink-600" role="status" aria-live="polite">{PAYMENT_STATUS_TEXT[paymentState]}</dd> : null}
        </div>
        <div><dt className="text-ink-500">ডেলিভারি ঠিকানা</dt><dd className="font-semibold">{order.shippingAddress.upazila}, {order.shippingAddress.district}</dd></div>
      </dl>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button render={<Link href={detailsHref} />} className="bg-brand-600 text-white hover:bg-brand-700">অর্ডারের বিবরণ দেখুন</Button>
        <Button render={<Link href="/categories" />} variant="outline">কেনাকাটা চালিয়ে যান</Button>
      </div>
    </div>
  );
}
