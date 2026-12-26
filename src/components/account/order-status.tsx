"use client";

import { CheckCircle2, Circle, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { ORDER_STATUS_STEPS } from "@/lib/orders";
import type { Order, OrderStatus } from "@/types";
import { useLocale } from "@/lib/i18n/use-locale";
import { dateText, orderStatusText } from "./locale-format";

const BADGE: Record<OrderStatus, string> = {
  pending: "bg-promo-50 text-promo-700",
  confirmed: "bg-sky-50 text-sky-700",
  processing: "bg-sky-50 text-sky-700",
  shipped: "bg-indigo-50 text-indigo-700",
  delivered: "bg-brand-50 text-brand-800",
  cancelled: "bg-danger/10 text-danger",
  returned: "bg-ink-100 text-ink-700",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { locale } = useLocale();
  return (
    <span className={cn("inline-flex rounded-full px-2.5 py-1 text-xs font-semibold", BADGE[status])}>
      {orderStatusText(status, locale)}
    </span>
  );
}

export function OrderTimeline({ order }: { order: Order }) {
  const { locale, pick } = useLocale();
  if (order.status === "cancelled") {
    return (
      <div className="flex items-center gap-2 rounded-xl bg-danger/10 p-4 text-sm font-medium text-danger">
        <XCircle className="size-5" aria-hidden /> {pick("এই অর্ডারটি বাতিল করা হয়েছে", "This order has been cancelled")}
      </div>
    );
  }
  // A returned order was delivered first, so the delivery steps stay ticked (the badge shows "returned").
  const currentIndex = ORDER_STATUS_STEPS.indexOf(order.status === "returned" ? "delivered" : order.status);
  return (
    <ol className="space-y-4" aria-label={pick("অর্ডারের অগ্রগতি", "Order progress")}>
      {ORDER_STATUS_STEPS.map((step, index) => {
        const done = index <= currentIndex;
        const record = order.timeline.find((t) => t.status === step);
        return (
          <li key={step} className="flex gap-3">
            <span className="mt-0.5">
              {done ? <CheckCircle2 className="size-5 text-brand-600" aria-hidden /> : <Circle className="size-5 text-ink-300" aria-hidden />}
            </span>
            <div className="min-w-0">
              <p className={cn("text-sm font-semibold", done ? "text-ink-900" : "text-ink-400")}>{orderStatusText(step, locale)}</p>
              {record ? <p className="text-xs text-ink-500">{record.note} · {dateText(record.at, locale)}</p> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
