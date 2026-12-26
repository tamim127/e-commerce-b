"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { FormError } from "@/components/forms/form-error";
import { ProductImage } from "@/components/shared/product-image";
import { SectionHeading } from "@/components/shared/section-heading";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { isAbortError } from "@/lib/api/client";
import { stockAlertsApi, type StockAlert } from "@/lib/api/features-a08";
import { toast } from "@/lib/toast";
import { callApi, errorMessage } from "@/services/backend.service";
import { useLocale } from "@/lib/i18n/use-locale";
import { dateText } from "./locale-format";

type ViewState =
  | { status: "loading" }
  | { status: "unavailable" }
  | { status: "error"; message: string }
  | { status: "ready"; items: StockAlert[] };

/** Feature #16: the signed-in customer's back-in-stock alerts, with removal. */
export function StockAlertsView() {
  const { pick } = useLocale();
  const ready = useAuthReady();
  const [state, setState] = useState<ViewState>({ status: "loading" });

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    stockAlertsApi
      .list({ signal: controller.signal })
      .then((items) =>
        setState(
          items === null
            ? { status: "unavailable" }
            : { status: "ready", items },
        ),
      )
      .catch((error: unknown) => {
        if (!isAbortError(error))
          setState({ status: "error", message: errorMessage(error) });
      });
    return () => controller.abort();
  }, [ready]);

  const remove = async (id: string) => {
    try {
      await callApi(() => stockAlertsApi.remove(id));
      setState((prev) =>
        prev.status === "ready"
          ? { status: "ready", items: prev.items.filter((a) => a.id !== id) }
          : prev,
      );
      toast(pick("অ্যালার্ট বাতিল করা হয়েছে", "Alert removed"));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  if (state.status === "loading") return <LoadingSkeleton className="h-64" />;
  if (state.status === "error") return <FormError message={state.message} />;
  if (state.status === "unavailable") {
    return (
      <EmptyState
        title={pick("স্টক অ্যালার্ট এখন দেখানো যাচ্ছে না", "Stock alerts are unavailable right now")}
        description={pick("সুবিধাটি এখনো চালু হয়নি বা সাময়িকভাবে বন্ধ আছে।", "This feature is not live yet or is paused for now.")}
      />
    );
  }
  if (state.items.length === 0) {
    return (
      <EmptyState
        icon={BellOff}
        title={pick("কোনো স্টক অ্যালার্ট নেই", "No stock alerts")}
        description={pick("কোনো পণ্য স্টক শেষ থাকলে পণ্যের পাতায় 'স্টকে এলে জানান' চাপুন।", "If a product is out of stock, tap 'Notify me when back' on its page.")}
        action={
          <Button render={<Link href="/categories" />} variant="outline">
            {pick("পণ্য দেখুন", "View products")}
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeading title={pick("স্টক অ্যালার্ট", "Stock alerts")} />
      <ul className="divide-y divide-ink-100 rounded-2xl glass">
        {state.items.map((alert) => (
          <li key={alert.id} className="flex items-center gap-4 p-4">
            <span className="relative size-14 shrink-0 overflow-hidden rounded-xl bg-white/50">
              <ProductImage
                src={alert.image ?? ""}
                alt={alert.productName}
                fill
                sizes="56px"
                className="object-cover"
              />
            </span>
            <div className="min-w-0 flex-1">
              {alert.productSlug ? (
                <Link
                  href={`/product/${encodeURIComponent(alert.productSlug)}`}
                  className="line-clamp-2 font-medium text-ink-900 hover:text-brand-700"
                >
                  {alert.productName}
                </Link>
              ) : (
                <p className="line-clamp-2 font-medium text-ink-900">
                  {alert.productName}
                </p>
              )}
              {alert.variantLabel ? (
                <p className="text-xs text-ink-500">{alert.variantLabel}</p>
              ) : null}
              <p className="text-xs text-ink-500">
                {alert.notified
                  ? pick("স্টক ফিরেছে, ইমেইল পাঠানো হয়েছে", "Back in stock, email sent")
                  : alert.createdAt
                    ? pick(`যুক্ত হয়েছে ${dateText(alert.createdAt, "bn")}`, `Added ${dateText(alert.createdAt, "en")}`)
                    : pick("অপেক্ষায় আছে", "Waiting")}
              </p>
            </div>
            <Button
              variant="outline"
              onClick={() => void remove(alert.id)}
              className="shrink-0"
            >
              {pick("বাতিল", "Remove")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
