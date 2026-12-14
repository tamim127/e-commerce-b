"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm, useWatch, type UseFormRegister } from "react-hook-form";
import { toast } from "sonner";
import { Lock, ShoppingBag, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { AddressFields } from "@/components/forms/address-fields";
import { FormField } from "@/components/forms/form-field";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { resolveCartLines, type ResolvedLine } from "@/lib/cart";
import {
  buildOrder,
  checkoutSchema,
  checkoutTotals,
  DELIVERY_OPTIONS,
  PAYMENT_OPTIONS,
  type CheckoutValues,
} from "@/lib/checkout";
import { formatCount, formatPrice } from "@/lib/format";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { useOrdersStore } from "@/stores/orders-store";
import type { Customer, Product } from "@/types";
import { cn } from "@/lib/utils";

export function CheckoutView({ products }: { products: Product[] }) {
  const hydrated = useIsHydrated();
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const user = useAuthStore((s) => s.user);

  if (!hydrated) {
    return (
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]" aria-busy="true">
        <LoadingSkeleton className="h-[32rem]" />
        <LoadingSkeleton className="h-96" />
      </div>
    );
  }

  const lines = resolveCartLines(items, products).filter((line) => line.quantity > 0);
  if (lines.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="চেকআউট করার মতো পণ্য নেই"
        description="কার্টে পণ্য যোগ করে আবার চেষ্টা করুন।"
        action={<Button render={<Link href="/categories" />} className="bg-brand-600 text-white hover:bg-brand-700">কেনাকাটা শুরু করুন</Button>}
      />
    );
  }

  return <CheckoutForm lines={lines} couponCode={couponCode} user={user} />;
}

function CheckoutForm({ lines, couponCode, user }: { lines: ResolvedLine[]; couponCode: string | null; user: Customer | null }) {
  const router = useRouter();
  const clearCart = useCartStore((s) => s.clear);
  const placeOrder = useOrdersStore((s) => s.placeOrder);
  const defaultAddress = user?.addresses.find((a) => a.isDefault) ?? user?.addresses[0];

  const form = useForm<CheckoutValues>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      fullName: defaultAddress?.fullName ?? user?.fullName ?? "",
      phone: defaultAddress?.phone ?? user?.phone ?? "",
      email: user?.email ?? "",
      division: defaultAddress?.division ?? "",
      district: defaultAddress?.district ?? "",
      upazila: defaultAddress?.upazila ?? "",
      addressLine: defaultAddress?.addressLine ?? "",
      deliveryMethod: "standard",
      paymentMethod: "cod",
      walletNumber: "",
      cardLast4: "",
      cardholderName: "",
    },
  });

  const deliveryMethod = useWatch({ control: form.control, name: "deliveryMethod" });
  const paymentMethod = useWatch({ control: form.control, name: "paymentMethod" });
  const totals = checkoutTotals(lines, couponCode, deliveryMethod, new Date());

  const onSubmit = form.handleSubmit(async (values) => {
    await new Promise((resolve) => setTimeout(resolve, 900)); // simulated order request
    const now = new Date();
    const order = buildOrder(lines, values, checkoutTotals(lines, couponCode, values.deliveryMethod, now), user?.id ?? "guest", now);
    placeOrder(order);
    clearCart();
    toast.success("অর্ডার সফলভাবে দেওয়া হয়েছে", { description: `অর্ডার নম্বর: ${order.orderNumber}` });
    router.push(`/checkout/success?order=${encodeURIComponent(order.orderNumber)}`);
  });

  const savedAddresses = user?.addresses ?? [];

  return (
    <FormProvider {...form}>
      <form onSubmit={onSubmit} noValidate className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section aria-labelledby="customer-title" className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card sm:p-6">
            <h2 id="customer-title" className="flex items-center gap-2 text-base font-bold text-ink-900">
              <UserRound className="size-5 text-brand-600" aria-hidden /> গ্রাহকের তথ্য
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <FormField id="email" label="ইমেইল" required error={form.formState.errors.email?.message} className="sm:col-span-2">
                <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(form.formState.errors.email)} {...form.register("email")} />
              </FormField>
            </div>
          </section>

          <section aria-labelledby="address-title" className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="address-title" className="text-base font-bold text-ink-900">ডেলিভারি ঠিকানা</h2>
              {savedAddresses.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {savedAddresses.map((address) => (
                    <button
                      key={address.id}
                      type="button"
                      onClick={() => {
                        form.setValue("fullName", address.fullName);
                        form.setValue("phone", address.phone);
                        form.setValue("division", address.division);
                        form.setValue("district", address.district);
                        form.setValue("upazila", address.upazila);
                        form.setValue("addressLine", address.addressLine);
                        toast(`“${address.label}” ঠিকানা ব্যবহার করা হয়েছে`);
                      }}
                      className="rounded-full border border-ink-200 px-3 py-1 text-xs font-medium text-ink-700 transition hover:border-brand-400 hover:text-brand-700"
                    >
                      {address.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="mt-5">
              <AddressFields />
            </div>
          </section>

          <section aria-labelledby="delivery-title" className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card sm:p-6">
            <h2 id="delivery-title" className="text-base font-bold text-ink-900">ডেলিভারি পদ্ধতি</h2>
            <div className="mt-4 grid gap-3" role="radiogroup" aria-label="ডেলিভারি পদ্ধতি">
              {DELIVERY_OPTIONS.map((option) => (
                <OptionCard
                  key={option.value}
                  name="deliveryMethod"
                  value={option.value}
                  label={option.label}
                  description={option.description}
                  price={formatPrice(
                    checkoutTotals(lines, couponCode, option.value, new Date()).shipping,
                  )}
                  register={form.register}
                  checked={deliveryMethod === option.value}
                />
              ))}
            </div>
          </section>

          <section aria-labelledby="payment-title" className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card sm:p-6">
            <h2 id="payment-title" className="text-base font-bold text-ink-900">পেমেন্ট পদ্ধতি</h2>
            <div className="mt-4 grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="পেমেন্ট পদ্ধতি">
              {PAYMENT_OPTIONS.map((option) => (
                <OptionCard
                  key={option.value}
                  name="paymentMethod"
                  value={option.value}
                  label={option.label}
                  description={option.description}
                  register={form.register}
                  checked={paymentMethod === option.value}
                />
              ))}
            </div>

            {paymentMethod === "bkash" || paymentMethod === "nagad" ? (
              <div className="mt-5 rounded-xl bg-ink-50 p-4">
                <FormField id="walletNumber" label={`${paymentMethod === "bkash" ? "bKash" : "Nagad"} নম্বর`} required error={form.formState.errors.walletNumber?.message} hint="এটি শুধু সিমুলেশনের জন্য। কোনো টাকা কাটা হবে না।">
                  <Input id="walletNumber" type="tel" inputMode="tel" aria-invalid={Boolean(form.formState.errors.walletNumber)} {...form.register("walletNumber")} />
                </FormField>
              </div>
            ) : null}

            {paymentMethod === "card" ? (
              <div className="mt-5 grid gap-4 rounded-xl bg-ink-50 p-4 sm:grid-cols-2">
                <p className="text-xs text-ink-600 sm:col-span-2">
                  কার্ড পেমেন্ট শুধু সিমুলেশন। পূর্ণ কার্ড নম্বর নেওয়া বা সংরক্ষণ করা হয় না।
                </p>
                <FormField id="cardholderName" label="কার্ডধারীর নাম" required error={form.formState.errors.cardholderName?.message}>
                  <Input id="cardholderName" autoComplete="cc-name" aria-invalid={Boolean(form.formState.errors.cardholderName)} {...form.register("cardholderName")} />
                </FormField>
                <FormField id="cardLast4" label="কার্ডের শেষ ৪ সংখ্যা" required error={form.formState.errors.cardLast4?.message}>
                  <Input id="cardLast4" inputMode="numeric" maxLength={4} aria-invalid={Boolean(form.formState.errors.cardLast4)} {...form.register("cardLast4")} />
                </FormField>
              </div>
            ) : null}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-40">
          <section aria-labelledby="order-summary-title" className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
            <h2 id="order-summary-title" className="text-base font-bold text-ink-900">অর্ডার সারাংশ</h2>
            <ul className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1">
              {lines.map((line) => (
                <li key={line.lineId} className="flex items-start justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="line-clamp-2 font-medium text-ink-800">{line.product.name}</span>
                    {line.optionLabel ? <span className="block text-xs text-ink-500">{line.optionLabel}</span> : null}
                    <span className="text-xs text-ink-500">{formatCount(line.quantity)} × {formatPrice(line.unitPrice)}</span>
                  </span>
                  <span className="font-semibold text-ink-900">{formatPrice(line.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-5 space-y-2 border-t border-ink-100 pt-4 text-sm">
              <div className="flex justify-between"><dt className="text-ink-600">সাবটোটাল</dt><dd>{formatPrice(totals.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-600">ছাড়{totals.couponCode ? ` (${totals.couponCode})` : ""}</dt><dd className={totals.discount ? "text-brand-700" : ""}>{totals.discount ? `− ${formatPrice(totals.discount)}` : formatPrice(0)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-600">ডেলিভারি</dt><dd className={totals.shipping === 0 ? "text-brand-700" : ""}>{totals.shipping === 0 ? "ফ্রি" : formatPrice(totals.shipping)}</dd></div>
            </dl>
            <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-4">
              <span className="font-semibold text-ink-900">মোট</span>
              <span className="text-xl font-bold text-ink-900">{formatPrice(totals.total)}</span>
            </div>
            {totals.couponError ? <p className="mt-3 text-xs text-promo-700">{totals.couponError} — কুপনটি বাদ দেওয়া হয়েছে।</p> : null}
          </section>

          <Button type="submit" disabled={form.formState.isSubmitting} className="h-12 w-full gap-2 bg-brand-600 text-base text-white hover:bg-brand-700">
            <Lock className="size-4" aria-hidden />
            {form.formState.isSubmitting ? "অর্ডার দেওয়া হচ্ছে…" : `অর্ডার নিশ্চিত করুন · ${formatPrice(totals.total)}`}
          </Button>
          <p className="text-center text-xs text-ink-500">অর্ডার দেওয়ার মাধ্যমে আপনি আমাদের শর্তাবলি মেনে নিচ্ছেন।</p>
        </aside>
      </form>
    </FormProvider>
  );
}

interface OptionCardProps {
  name: "deliveryMethod" | "paymentMethod";
  value: string;
  label: string;
  description: string;
  price?: string;
  checked: boolean;
  register: UseFormRegister<CheckoutValues>;
}

function OptionCard({ name, value, label, description, price, checked, register }: OptionCardProps) {
  const id = `${name}-${value}`;
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition",
        checked ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-ink-200 bg-white hover:border-brand-300",
      )}
    >
      <input id={id} type="radio" value={value} className="mt-1 size-4 accent-brand-600" {...register(name)} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="font-semibold text-ink-900">{label}</span>
          {price ? <span className="text-sm font-semibold text-ink-800">{price}</span> : null}
        </span>
        <span className="mt-0.5 block text-xs text-ink-600">{description}</span>
      </span>
    </label>
  );
}

