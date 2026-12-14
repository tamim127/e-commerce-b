"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { OrderStatusBadge, OrderTimeline } from "./order-status";
import { formatCount, formatPrice } from "@/lib/format";
import { formatDateBn } from "@/lib/date";
import { orderItemCount } from "@/lib/orders";
import { useOrdersStore } from "@/stores/orders-store";
import { BD_PHONE } from "@/lib/checkout";
import type { Order } from "@/types";

const schema = z.object({
  orderNumber: z.string().trim().min(6, "অর্ডার নম্বর লিখুন"),
  phone: z.string().trim().regex(BD_PHONE, "অর্ডারে ব্যবহৃত মোবাইল নম্বর লিখুন"),
});
type TrackValues = z.infer<typeof schema>;

export function TrackOrderForm() {
  const orders = useOrdersStore((s) => s.orders);
  const [result, setResult] = useState<Order | "not-found" | null>(null);
  const form = useForm<TrackValues>({ resolver: zodResolver(schema), defaultValues: { orderNumber: "", phone: "" } });
  const errors = form.formState.errors;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <form
        noValidate
        onSubmit={form.handleSubmit(({ orderNumber, phone }) => {
          const match = orders.find(
            (o) => o.orderNumber.toUpperCase() === orderNumber.toUpperCase() && o.shippingAddress.phone === phone,
          );
          setResult(match ?? "not-found");
        })}
        className="h-fit space-y-4 rounded-2xl border border-ink-100 bg-white p-6 shadow-card"
      >
        <FormField id="orderNumber" label="অর্ডার নম্বর" required error={errors.orderNumber?.message} hint="যেমন BP-261201-1001">
          <Input id="orderNumber" className="font-mono" aria-invalid={Boolean(errors.orderNumber)} {...form.register("orderNumber")} />
        </FormField>
        <FormField id="phone" label="মোবাইল নম্বর" required error={errors.phone?.message}>
          <Input id="phone" type="tel" inputMode="tel" aria-invalid={Boolean(errors.phone)} {...form.register("phone")} />
        </FormField>
        <Button type="submit" className="h-11 w-full gap-2 bg-brand-600 text-white hover:bg-brand-700">
          <Search className="size-4" aria-hidden /> অবস্থা দেখুন
        </Button>
      </form>

      <div aria-live="polite">
        {result === null ? (
          <p className="text-sm text-ink-500">অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে আপনার অর্ডারের অবস্থা দেখুন।</p>
        ) : result === "not-found" ? (
          <div className="rounded-2xl border border-dashed border-ink-200 bg-white p-8 text-center">
            <p className="font-semibold text-ink-900">অর্ডারটি পাওয়া যায়নি</p>
            <p className="mt-1 text-sm text-ink-600">অর্ডার নম্বর ও মোবাইল নম্বর মিলিয়ে আবার চেষ্টা করুন।</p>
          </div>
        ) : (
          <div className="space-y-5 rounded-2xl border border-ink-100 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono font-semibold text-ink-900">{result.orderNumber}</p>
                <p className="text-xs text-ink-500">{formatDateBn(result.createdAt)} · {formatCount(orderItemCount(result))}টি পণ্য · {formatPrice(result.total)}</p>
              </div>
              <OrderStatusBadge status={result.status} />
            </div>
            <OrderTimeline order={result} />
          </div>
        )}
      </div>
    </div>
  );
}
