"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { CheckCircle2, Clock, XCircle } from "lucide-react";
import { ConfettiBurst } from "@/components/shared/motion/confetti-burst";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { FormError } from "@/components/forms/form-error";
import { CancelOrderDialog } from "@/components/account/cancel-order-dialog";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { IS_DEMO } from "@/config/app-mode";
import { isAbortError } from "@/lib/api/client";
import { formatCount, formatPrice } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { PAYMENT_OPTIONS } from "@/lib/checkout";
import { errorMessage } from "@/services/backend.service";
import { loadPaymentStatus, loadPlacedOrder, readOrderToken, startPayment } from "@/services/checkout.service";
import { orderOutcome, type OutcomeTone } from "./order-outcome";
import { paymentMethodName } from "./payment-labels";
import { PaymentProofCard } from "./wallet-payment";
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

const PAYMENT_STATUS_TEXT_EN: Record<PaymentStatus, string> = {
  pending: "Payment pending",
  authorized: "Payment authorised",
  paid: "Payment complete",
  failed: "Payment failed",
  refunded: "Money refunded",
  partially_refunded: "Partly refunded",
  cancelled: "Payment cancelled",
};

const TONE_STYLE: Record<OutcomeTone, { icon: typeof CheckCircle2; className: string }> = {
  success: { icon: CheckCircle2, className: "bg-brand-50 text-brand-600" },
  waiting: { icon: Clock, className: "bg-promo-50 text-promo-600" },
  problem: { icon: XCircle, className: "bg-danger/10 text-danger" },
};

/** "Pay again" for an order that still awaits payment: a new POST /payments/initiate, then the provider redirect. */
function RetryPaymentButton({ orderNumber }: { orderNumber: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { pick } = useLocale();
  const retry = async () => {
    setPending(true);
    setError(null);
    try {
      const redirect = await startPayment(orderNumber, readOrderToken(orderNumber));
      if (redirect) window.location.assign(redirect);
      else window.location.reload();
    } catch (err) {
      setError(errorMessage(err));
      setPending(false);
    }
  };
  return (
    <div className="flex flex-col items-center gap-2">
      <Button onClick={() => void retry()} disabled={pending} className="bg-brand-600 text-white hover:bg-brand-700">
        {pending ? pick("অপেক্ষা করুন…", "Please wait…") : pick("আবার পেমেন্ট করুন", "Pay again")}
      </Button>
      {error ? <FormError message={error} /> : null}
    </div>
  );
}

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

  // After a customer cancels (feature #17) the page shows the returned order without another request.
  const replaceOrder = (order: Order) => setState((prev) => ({ ...prev, order }));
  return orderNumber ? { ...state, replaceOrder } : { order: null, error: null, replaceOrder };
}

export function OrderSuccess({ orderNumber }: { orderNumber: string | null }) {
  const hydrated = useIsHydrated();
  const localOrder = useOrdersStore((s) => s.orders.find((o) => o.orderNumber === orderNumber));
  const remote = useServerOrder(orderNumber);
  const { locale, pick } = useLocale();
  const money = (amount: number) => formatPrice(amount, { bengaliDigits: locale === "en" ? false : undefined });
  const fmtCount = (n: number) => (locale === "en" ? new Intl.NumberFormat("en-IN").format(n) : formatCount(n));
  const signedIn = useAuthStore((s) => s.status === "authenticated");
  const order = IS_DEMO ? localOrder : remote.order;

  if (!IS_DEMO && remote.error) return <FormError message={remote.error} />;
  if (!hydrated || (!IS_DEMO && order === undefined)) return <LoadingSkeleton className="h-96" />;
  if (!order && !IS_DEMO && orderNumber && !signedIn && !readOrderToken(orderNumber)) {
    // Typical after a payment provider returns the shopper on another origin or in a new tab: the guest access
    // token lives in this tab's sessionStorage only, so the order cannot be shown here. It still exists.
    return (
      <EmptyState
        headingLevel={1}
        title={pick("এই ডিভাইসে অর্ডারের বিবরণ দেখানো যাচ্ছে না", "We cannot show the order details on this device")}
        description={pick(
          `অর্ডার নম্বর ${orderNumber}। পেমেন্ট ও অর্ডারের অবস্থা জানতে অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে অর্ডার ট্র্যাক করুন, অথবা অ্যাকাউন্টে লগইন করুন।`,
          `Order number ${orderNumber}. To check the payment and order status, track your order with the order number and mobile number, or log in to your account.`,
        )}
        action={<Button render={<Link href={`/track-order?order=${encodeURIComponent(orderNumber)}`} />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("অর্ডার ট্র্যাক করুন", "Track order")}</Button>}
      />
    );
  }
  if (!order) {
    return (
      <EmptyState
        headingLevel={1}
        title={pick("অর্ডারটি পাওয়া যায়নি", "Order not found")}
        description={pick("অর্ডার নম্বরটি সঠিক কিনা দেখুন, অথবা অর্ডার ট্র্যাক করুন।", "Check that the order number is correct, or track your order.")}
        action={<Button render={<Link href="/track-order" />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("অর্ডার ট্র্যাক করুন", "Track order")}</Button>}
      />
    );
  }

  const payment = paymentMethodName(order.paymentMethod, order.paymentMethodLabel ?? PAYMENT_OPTIONS.find((p) => p.value === order.paymentMethod)?.label ?? order.paymentMethod, locale);
  const paymentState = IS_DEMO ? undefined : remote.payment;
  // Guests have no account page; they follow the order through tracking.
  const outcome = orderOutcome({ paymentMethod: order.paymentMethod, orderStatus: order.status, payment: paymentState, demo: IS_DEMO, locale });
  const tone = TONE_STYLE[outcome.tone];
  const ToneIcon = tone.icon;
  const detailsHref = IS_DEMO || order.customerId ? `/account/orders/${encodeURIComponent(order.orderNumber)}` : "/track-order";

  return (
    <div className="mx-auto max-w-2xl rounded-3xl glass p-6 text-center sm:p-10">
      {outcome.tone === "success" ? <ConfettiBurst key={order.orderNumber} onceKey={order.orderNumber} /> : null}
      <span className={`mx-auto flex size-16 items-center justify-center rounded-full ${tone.className}`}>
        <ToneIcon className="size-9" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-bold text-ink-900" data-testid="order-outcome-heading">{outcome.heading}</h1>
      <p className="mt-2 text-sm text-ink-600" role="status" aria-live="polite">{outcome.summary}</p>
      <p className="mt-2 text-sm text-ink-600">{pick("অর্ডার নম্বর", "Order number")} <span className="font-mono font-semibold text-ink-900">{order.orderNumber}</span></p>

      <dl className="mt-6 grid gap-3 rounded-2xl bg-white/50 p-5 text-left text-sm sm:grid-cols-2">
        <div><dt className="text-ink-500">{pick("পণ্যের সংখ্যা", "Items")}</dt><dd className="font-semibold">{pick(`${fmtCount(order.items.reduce((s, i) => s + i.quantity, 0))} টি`, fmtCount(order.items.reduce((s, i) => s + i.quantity, 0)))}</dd></div>
        <div><dt className="text-ink-500">{pick("মোট পরিশোধযোগ্য", "Total to pay")}</dt><dd className="font-semibold">{money(order.total)}</dd></div>
        <div>
          <dt className="text-ink-500">{pick("পেমেন্ট", "Payment")}</dt>
          <dd className="font-semibold">{payment}</dd>
          {paymentState && order.paymentMethod !== "cod" ? <dd className="text-xs text-ink-600">{(locale === "en" ? PAYMENT_STATUS_TEXT_EN : PAYMENT_STATUS_TEXT)[paymentState]}</dd> : null}
        </div>
        <div><dt className="text-ink-500">{pick("ডেলিভারি ঠিকানা", "Delivery address")}</dt><dd className="font-semibold">{order.shippingAddress.upazila}, {order.shippingAddress.district}</dd></div>
      </dl>

      {!IS_DEMO && order.paymentProofs?.length ? (
        <div className="mt-6">
          <PaymentProofCard order={order} onUpdated={remote.replaceOrder} money={money} />
        </div>
      ) : null}

      {outcome.canRetryPayment ? (
        <div className="mt-6">
          <RetryPaymentButton orderNumber={order.orderNumber} />
        </div>
      ) : null}

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button render={<Link href={detailsHref} />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("অর্ডারের বিবরণ দেখুন", "View order details")}</Button>
        {!IS_DEMO && (signedIn || readOrderToken(order.orderNumber)) ? (
          <Button render={<Link href={`/invoice?order=${encodeURIComponent(order.orderNumber)}`} />} variant="outline">{pick("ইনভয়েস দেখুন", "View invoice")}</Button>
        ) : null}
        <Button render={<Link href="/categories" />} variant="outline">{pick("কেনাকাটা চালিয়ে যান", "Continue shopping")}</Button>
      </div>
      {!IS_DEMO && order.canCancel ? (
        <div className="mt-4">
          <CancelOrderDialog
            orderNumber={order.orderNumber}
            token={signedIn ? undefined : readOrderToken(order.orderNumber)}
            onCancelled={remote.replaceOrder}
            className="text-danger hover:text-danger"
          />
        </div>
      ) : null}
    </div>
  );
}
