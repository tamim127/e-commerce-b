"use client";

import { useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { OrderStatusBadge, OrderTimeline } from "./order-status";
import { ShipmentTracker } from "./shipment-tracker";
import { mapTrackedOrder } from "@/lib/api/mappers";
import { useLiveOrder } from "@/lib/realtime";
import { formatCount } from "@/lib/format";
import { orderItemCount } from "@/lib/orders";
import { FormError } from "@/components/forms/form-error";
import { applyFieldErrors } from "@/lib/api/form-errors";
import { errorMessage, trackOrderRequest } from "@/services/backend.service";
import { bdPhone } from "@/lib/checkout";
import type { Order } from "@/types";
import { useLocale } from "@/lib/i18n/use-locale";
import type { Locale } from "@/stores/locale-store";
import { countText, dateText, priceText } from "./locale-format";

function buildSchema(locale: Locale) {
  const p = (bn: string, en: string) => (locale === "en" ? en : bn);
  return z.object({
    orderNumber: z.string().trim().min(6, p("অর্ডার নম্বর লিখুন", "Enter the order number")),
    phone: bdPhone(p("অর্ডারে ব্যবহৃত মোবাইল নম্বর লিখুন", "Enter the mobile number used for the order")),
  });
}
type TrackValues = z.infer<ReturnType<typeof buildSchema>>;

export function TrackOrderForm() {
  const { locale, pick } = useLocale();
  const schema = useMemo(() => buildSchema(locale), [locale]);
  const [result, setResult] = useState<Order | "not-found" | null>(null);
  // The phone that matched, kept only in memory: it is the proof for following the order live (same as the form).
  const [proofPhone, setProofPhone] = useState<string | undefined>(undefined);
  const followed = result && result !== "not-found" ? result.orderNumber : null;
  const live = useLiveOrder(followed, proofPhone, (view) => setResult(mapTrackedOrder(view)));
  const form = useForm<TrackValues>({ resolver: zodResolver(schema), defaultValues: { orderNumber: "", phone: "" } });
  const errors = form.formState.errors;

  // /track-order?order=KB-… (link from the checkout result page): prefill the order number only.
  useEffect(() => {
    const order = new URLSearchParams(window.location.search).get("order")?.trim();
    if (order && /^[A-Za-z0-9-]{6,40}$/.test(order) && !form.getValues("orderNumber")) form.setValue("orderNumber", order);
  }, [form]);

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <form method="post"
        noValidate
        onSubmit={form.handleSubmit(async ({ orderNumber, phone }) => {
          try {
            const match = await trackOrderRequest({ orderNumber, phone });
            setProofPhone(match ? phone : undefined);
            setResult(match ?? "not-found");
          } catch (error) {
            setResult(null);
            setProofPhone(undefined);
            if (!applyFieldErrors(error, form.setError, ["orderNumber", "phone"])) form.setError("root", { message: errorMessage(error) });
          }
        })}
        className="h-fit space-y-4 rounded-2xl glass p-6 "
      >
        <FormField id="orderNumber" label={pick("অর্ডার নম্বর", "Order number")} required error={errors.orderNumber?.message} hint={pick("যেমন BP-261201-1001", "For example BP-261201-1001")}>
          <Input id="orderNumber" autoComplete="off" className="font-mono" aria-invalid={Boolean(errors.orderNumber)} {...form.register("orderNumber")} />
        </FormField>
        <FormField id="phone" label={pick("মোবাইল নম্বর", "Mobile number")} required error={errors.phone?.message}>
          <Input id="phone" type="tel" inputMode="tel" autoComplete="tel" aria-invalid={Boolean(errors.phone)} {...form.register("phone")} />
        </FormField>
        <FormError message={form.formState.errors.root?.message} />
        <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full gap-2 bg-brand-600 text-white hover:bg-brand-700">
          <Search className="size-4" aria-hidden /> {form.formState.isSubmitting ? pick("খোঁজা হচ্ছে…", "Searching…") : pick("অবস্থা দেখুন", "Check status")}
        </Button>
      </form>

      <div aria-live="polite">
        {result === null ? (
          <p className="text-sm text-ink-500">{pick("অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে আপনার অর্ডারের অবস্থা দেখুন।", "Enter your order number and mobile number to see your order status.")}</p>
        ) : result === "not-found" ? (
          <div className="rounded-2xl border border-dashed border-ink-300 bg-white/50 p-8 text-center backdrop-blur-md">
            <p className="font-semibold text-ink-900">{pick("অর্ডারটি পাওয়া যায়নি", "Order not found")}</p>
            <p className="mt-1 text-sm text-ink-600">{pick("অর্ডার নম্বর ও মোবাইল নম্বর মিলিয়ে আবার চেষ্টা করুন।", "Check the order number and mobile number and try again.")}</p>
          </div>
        ) : (
          <div className="space-y-5 rounded-2xl glass p-6 ">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono font-semibold text-ink-900">{result.orderNumber}</p>
                <p className="text-xs text-ink-500">{dateText(result.createdAt, locale)} · {pick(`${formatCount(orderItemCount(result))}টি পণ্য`, `${countText(orderItemCount(result), "en")} items`)} · {priceText(result.total, locale)}</p>
              </div>
              <OrderStatusBadge status={result.status} />
            </div>
            <OrderTimeline order={result} />
            {result.shipment ? (
              <div className="border-t border-ink-100 pt-5">
                <ShipmentTracker shipment={result.shipment} live={live} />
              </div>
            ) : live ? (
              <p className="text-xs text-ink-500">{pick("কুরিয়ারে পাঠানো হলে এখানে নিজে থেকেই পার্সেলের অবস্থা দেখা যাবে।", "Once the order is sent by courier, the parcel status will appear here automatically.")}</p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
