"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { FormProvider, useForm, useWatch, type Control, type UseFormRegister } from "react-hook-form";
import { toast } from "@/lib/toast";
import { Check, Lock, ShoppingBag, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { AddressFields } from "@/components/forms/address-fields";
import { FormField } from "@/components/forms/form-field";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { resolveCartLines, type ResolvedLine } from "@/lib/cart";
import { normalizePhone, standardDeliveryDescription } from "@/lib/checkout";
import { IS_DEMO } from "@/config/app-mode";
import { FormError } from "@/components/forms/form-error";
import { callApi, errorMessage, orderRequest } from "@/services/backend.service";
import { createAttemptKeys, placeOrder, startPayment } from "@/services/checkout.service";
import { createLatestRequest, isAbortError } from "@/lib/api/client";
import { applyFieldErrors } from "@/lib/api/form-errors";
import type { CheckoutQuote, PaymentOption, ShippingOption } from "@/lib/api/mappers";
import { checkoutApi } from "@/lib/api/storefront";
import { invalidateOrders } from "@/hooks/use-orders";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { useFeatureSettings } from "@/components/conversion/use-feature-settings";
import { z } from "@/lib/zod";
import { ApiError } from "@/types/api";
import {
  buildAddressSchema,
  checkoutSchema,
  checkoutTotals,
  DELIVERY_OPTIONS,
  PAYMENT_OPTIONS,
  type CheckoutValues,
} from "@/lib/checkout";
import { formatCount, formatPrice } from "@/lib/format";
import { useLocale } from "@/lib/i18n/use-locale";
import { paymentOptionText } from "./payment-labels";
import { AdvanceWalletPicker, isWalletKey, PaymentMark, WalletMark, WalletPaymentPanel } from "./wallet-payment";
import { Input } from "@/components/ui/input";
import { useAuthStore } from "@/stores/auth-store";
import { useCartStore } from "@/stores/cart-store";
import { useOrdersStore } from "@/stores/orders-store";
import type { Customer, Order, Product } from "@/types";
import { cn } from "@/lib/utils";

/**
 * Production form: delivery/payment are the API's method ids; no simulated wallet/card fields are collected.
 * Built per language so the validation messages follow the language switch.
 */
function apiCheckoutSchema(locale: "bn" | "en") {
  const en = locale === "en";
  return buildAddressSchema(locale).extend({
    email: z.email(en ? "Enter a valid email address" : "সঠিক ইমেইল ঠিকানা লিখুন"),
    deliveryMethod: z.string().min(1, en ? "Choose a delivery method" : "ডেলিভারি পদ্ধতি বেছে নিন"),
    paymentMethod: z.string().min(1, en ? "Choose a payment method" : "পেমেন্ট পদ্ধতি বেছে নিন"),
    walletNumber: z.string(),
    cardLast4: z.string(),
    cardholderName: z.string(),
    // Send-money proof (bKash / Nagad / Rocket, or the cash-on-delivery advance); checked in onSubmit because it depends on the choice.
    proofWallet: z.string(),
    proofSenderNumber: z.string(),
    proofTrxId: z.string(),
  });
}

/** Form values in both modes (demo narrows delivery/payment to its fixed option lists). */
type FormValues = Omit<CheckoutValues, "deliveryMethod" | "paymentMethod"> & {
  deliveryMethod: string;
  paymentMethod: string;
  proofWallet: string;
  proofSenderNumber: string;
  proofTrxId: string;
};

interface CheckoutOptions {
  delivery: Array<{ value: string; label: string; description: string; fee?: number }>;
  payment: PaymentOption[];
}

const FORM_FIELDS = [
  "fullName",
  "phone",
  "email",
  "division",
  "district",
  "upazila",
  "addressLine",
  "deliveryMethod",
  "paymentMethod",
  "proofWallet",
  "proofSenderNumber",
  "proofTrxId",
] as const;

const SENDER_NUMBER = /^01[3-9]\d{8,9}$/;
const TRX_ID = /^[A-Z0-9]{6,20}$/;

export function CheckoutView({ products }: { products: Product[] }) {
  const hydrated = useIsHydrated();
  const authReady = useAuthReady();
  const { pick } = useLocale();
  const items = useCartStore((s) => s.items);
  const couponCode = useCartStore((s) => s.couponCode);
  const server = useCartStore((s) => s.server);
  const syncError = useCartStore((s) => s.syncError);
  const refreshFromServer = useCartStore((s) => s.refreshFromServer);
  const user = useAuthStore((s) => s.user);
  const [options, setOptions] = useState<CheckoutOptions | null>(IS_DEMO ? { delivery: DELIVERY_OPTIONS, payment: PAYMENT_OPTIONS } : null);
  const [optionsError, setOptionsError] = useState<string | null>(null);

  // Production: current server cart (prices/stock) and the enabled shipping/payment methods.
  useEffect(() => {
    if (IS_DEMO) return;
    void refreshFromServer();
    let cancelled = false;
    Promise.all([callApi(() => checkoutApi.shippingMethods()), callApi(() => checkoutApi.paymentMethods())])
      .then(([delivery, payment]: [ShippingOption[], PaymentOption[]]) => {
        if (!cancelled) setOptions({ delivery, payment });
      })
      .catch((error: unknown) => {
        if (!cancelled) setOptionsError(errorMessage(error));
      });
    return () => {
      cancelled = true;
    };
  }, [refreshFromServer]);

  if (!IS_DEMO && hydrated && ((!server && syncError) || optionsError)) {
    return (
      <div className="space-y-3">
        <FormError message={optionsError ?? syncError ?? undefined} />
        <Button variant="outline" onClick={() => window.location.reload()}>{pick("আবার চেষ্টা করুন", "Try again")}</Button>
      </div>
    );
  }

  if (!hydrated || !authReady || !options || (!IS_DEMO && !server)) {
    return (
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_380px]" aria-busy="true">
        <LoadingSkeleton className="h-[32rem]" />
        <LoadingSkeleton className="h-96" />
      </div>
    );
  }

  const lines = (server ? server.lines : resolveCartLines(items, products)).filter((line) => line.quantity > 0);
  if (lines.length === 0 || options.delivery.length === 0 || options.payment.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title={pick("চেকআউট করার মতো পণ্য নেই", "No items to check out")}
        description={pick("কার্টে পণ্য যোগ করে আবার চেষ্টা করুন।", "Add items to your cart and try again.")}
        action={<Button render={<Link href="/categories" />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("কেনাকাটা শুরু করুন", "Start shopping")}</Button>}
      />
    );
  }

  if (server?.hasIssues) {
    // The API refuses orders while any cart line is unavailable or reduced: send the shopper to review the cart.
    return (
      <EmptyState
        icon={ShoppingBag}
        title={pick("কার্টের কিছু পণ্যে পরিবর্তন হয়েছে", "Some items in your cart have changed")}
        description={pick("স্টক বা দামের পরিবর্তন দেখে নিন, তারপর চেকআউট করুন।", "Check the stock and price changes, then check out.")}
        action={<Button render={<Link href="/cart" />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("কার্ট দেখুন", "View cart")}</Button>}
      />
    );
  }

  return <CheckoutForm lines={lines} couponCode={server ? server.couponCode : couponCode} user={user} options={options} />;
}

function CheckoutForm({ lines, couponCode, user, options }: { lines: ResolvedLine[]; couponCode: string | null; user: Customer | null; options: CheckoutOptions }) {
  const { settings: featureSettings } = useFeatureSettings();
  const freeDeliveryThreshold = featureSettings.freeDeliveryThreshold;
  const router = useRouter();
  const clearCart = useCartStore((s) => s.clear);
  const refreshFromServer = useCartStore((s) => s.refreshFromServer);
  const storeOrder = useOrdersStore((s) => s.placeOrder);
  const defaultAddress = user?.addresses.find((a) => a.isDefault) ?? user?.addresses[0];
  const attemptKeys = useMemo(() => createAttemptKeys(), []);
  const { locale, pick } = useLocale();
  const money = (amount: number) => formatPrice(amount, { bengaliDigits: locale === "en" ? false : undefined });
  const fmtCount = (n: number) => (locale === "en" ? new Intl.NumberFormat("en-IN").format(n) : formatCount(n));
  const apiSchema = useMemo(() => apiCheckoutSchema(locale), [locale]);

  const form = useForm<FormValues>({
    resolver: zodResolver(IS_DEMO ? checkoutSchema : apiSchema) as never,
    defaultValues: {
      fullName: defaultAddress?.fullName ?? user?.fullName ?? "",
      phone: defaultAddress?.phone ?? user?.phone ?? "",
      email: user?.email ?? "",
      division: defaultAddress?.division ?? "",
      district: defaultAddress?.district ?? "",
      upazila: defaultAddress?.upazila ?? "",
      addressLine: defaultAddress?.addressLine ?? "",
      deliveryMethod: IS_DEMO ? "standard" : options.delivery[0]?.value ?? "",
      paymentMethod: IS_DEMO ? "cod" : options.payment[0]?.value ?? "",
      walletNumber: "",
      cardLast4: "",
      cardholderName: "",
      proofWallet: options.payment.find((o) => o.value === "cod")?.advance?.wallets[0]?.method ?? "bkash",
      proofSenderNumber: "",
      proofTrxId: "",
    },
  });

  const deliveryMethod = useWatch({ control: form.control, name: "deliveryMethod" });
  const paymentMethod = useWatch({ control: form.control, name: "paymentMethod" });
  const proofWallet = useWatch({ control: form.control, name: "proofWallet" });
  // No quote while the order is being placed or once it exists: POST /orders empties the server cart, so a quote sent in
  // that window (a debounced one firing, or the coupon change when the local cart is cleared) gets a 422 for an empty cart.
  const [orderPlaced, setOrderPlaced] = useState(false);
  const quote = useServerQuote(form.control, couponCode, !orderPlaced && !form.formState.isSubmitting);
  const demoTotals = IS_DEMO ? checkoutTotals(lines, couponCode, deliveryMethod as CheckoutValues["deliveryMethod"], new Date(), freeDeliveryThreshold) : null;
  const subtotalNow = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  // Production shows only server totals: the cart subtotal until the quote for this address/method arrives.
  const totals = demoTotals ?? {
    subtotal: quote.value?.subtotal ?? subtotalNow,
    discount: quote.value?.discount ?? 0,
    shipping: quote.value?.shipping ?? 0,
    total: quote.value?.total ?? subtotalNow,
    couponCode: quote.value?.couponCode ?? couponCode ?? undefined,
    couponError: quote.value?.couponError,
  };
  const shippingKnown = IS_DEMO || Boolean(quote.value);

  // Send money (bKash / Nagad / Rocket): the whole order, or only the delivery charge of a cash-on-delivery order.
  const selectedPayment = options.payment.find((o) => o.value === paymentMethod);
  const manualWallet = !IS_DEMO && selectedPayment?.manual && isWalletKey(selectedPayment.value) ? selectedPayment : null;
  const advanceOption = !IS_DEMO && selectedPayment?.value === "cod" ? selectedPayment.advance : undefined;
  const advanceWallet = advanceOption ? (advanceOption.wallets.find((w) => w.method === proofWallet) ?? advanceOption.wallets[0]) : undefined;
  const advanceDue = Boolean(advanceWallet) && shippingKnown && totals.shipping > 0;
  const proofFields = {
    senderNumber: form.register("proofSenderNumber"),
    trxId: form.register("proofTrxId"),
    senderError: form.formState.errors.proofSenderNumber?.message,
    trxError: form.formState.errors.proofTrxId?.message,
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (IS_DEMO) {
      let order: Order;
      try {
        order = await orderRequest({ customerId: user?.id ?? "guest", values: values as CheckoutValues, couponCode, lines, freeDeliveryThreshold });
      } catch (error) {
        form.setError("root", { message: errorMessage(error) });
        return;
      }
      storeOrder(order);
      clearCart();
      toast.success(pick("ডেমো অর্ডার (প্রকৃত অর্ডার নয়)", "Demo order (not a real order)"), { description: `${pick("অর্ডার নম্বর", "Order number")}: ${order.orderNumber}` });
      router.push(`/checkout/success?order=${encodeURIComponent(order.orderNumber)}`);
      return;
    }

    // The send-money proof is checked here (not in the schema) because whether it is needed depends on the payment choice.
    let proof: { wallet?: string; senderNumber: string; trxId: string } | undefined;
    if (manualWallet || (advanceDue && advanceWallet)) {
      const senderNumber = normalizePhone(values.proofSenderNumber ?? "");
      const trxId = (values.proofTrxId ?? "").replace(/\s+/g, "").toUpperCase();
      let invalid = false;
      if (!SENDER_NUMBER.test(senderNumber)) {
        form.setError("proofSenderNumber", { type: "validate", message: pick("আপনার নম্বর সঠিকভাবে লিখুন (01XXXXXXXXX)", "Enter your number correctly (01XXXXXXXXX)") }, { shouldFocus: true });
        invalid = true;
      }
      if (!TRX_ID.test(trxId)) {
        form.setError("proofTrxId", { type: "validate", message: pick("TrxID লিখুন (৬–২০টি অক্ষর বা সংখ্যা)", "Enter the TrxID (6–20 letters or digits)") }, { shouldFocus: !invalid });
        invalid = true;
      }
      if (invalid) return;
      proof = { ...(advanceDue && advanceWallet ? { wallet: advanceWallet.method } : {}), senderNumber, trxId };
    }

    const payload = {
      customer: { fullName: values.fullName, phone: values.phone, email: values.email },
      shippingAddress: { fullName: values.fullName, phone: values.phone, division: values.division, district: values.district, upazila: values.upazila, addressLine: values.addressLine },
      shippingMethodId: values.deliveryMethod,
      paymentMethod: values.paymentMethod,
      ...(proof ? { proof } : {}),
      ...(couponCode ? { couponCode } : {}),
      ...(quote.value ? { expectedTotal: quote.value.total } : {}),
    };
    try {
      const { order, accessToken } = await placeOrder(payload, attemptKeys.keyFor(payload));
      setOrderPlaced(true);
      attemptKeys.reset();
      invalidateOrders();
      // The API emptied the server cart when it created the order; mirror that locally.
      useCartStore.setState({ items: [], couponCode: null, server: null });
      void refreshFromServer();
      toast.success(pick("অর্ডার সফলভাবে দেওয়া হয়েছে", "Order placed successfully"), { description: `${pick("অর্ডার নম্বর", "Order number")}: ${order.orderNumber}` });
      const successUrl = `/checkout/success?order=${encodeURIComponent(order.orderNumber)}`;
      // Cash on delivery and send money have no payment page: the proof already went with the order.
      if (values.paymentMethod.toLowerCase() !== "cod" && !manualWallet) {
        try {
          const redirect = await startPayment(order.orderNumber, accessToken);
          if (redirect) {
            window.location.assign(redirect);
            return;
          }
        } catch (error) {
          // The order exists; payment can be retried from the success page.
          toast.error(errorMessage(error));
        }
      }
      router.push(successUrl);
    } catch (error) {
      if (error instanceof ApiError && (error.code === "OUT_OF_STOCK" || error.code === "PRICE_CHANGED")) {
        // Show the server's current availability/prices before the customer tries again.
        await refreshFromServer();
        quote.refresh();
      }
      if (error instanceof ApiError && error.code === "IDEMPOTENCY_CONFLICT") attemptKeys.reset();
      const mapped = applyFieldErrors(error, form.setError, FORM_FIELDS, {
        shippingMethodId: "deliveryMethod",
        "customer.fullName": "fullName",
        "customer.phone": "phone",
        "customer.email": "email",
        "proof.senderNumber": "proofSenderNumber",
        "proof.trxId": "proofTrxId",
        "proof.wallet": "proofWallet",
      });
      if (!mapped) form.setError("root", { message: errorMessage(error) });
    }
  });

  const savedAddresses = user?.addresses ?? [];

  return (
    <FormProvider {...form}>
      <form method="post" onSubmit={onSubmit} noValidate className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          <section aria-labelledby="customer-title" className="rounded-2xl glass p-5 sm:p-6">
            <h2 id="customer-title" className="flex items-center gap-2 text-base font-bold text-ink-900">
              <UserRound className="size-5 text-brand-600" aria-hidden /> {pick("গ্রাহকের তথ্য", "Customer details")}
            </h2>
            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormField id="email" label={pick("ইমেইল", "Email")} required error={form.formState.errors.email?.message} className="sm:col-span-2">
                <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(form.formState.errors.email)} {...form.register("email")} />
              </FormField>
            </div>
          </section>

          <section aria-labelledby="address-title" className="rounded-2xl glass p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="address-title" className="text-base font-bold text-ink-900">{pick("ডেলিভারি ঠিকানা", "Delivery address")}</h2>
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
                        toast(pick(`“${address.label}” ঠিকানা ব্যবহার করা হয়েছে`, `Using the “${address.label}” address`));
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

          <section aria-labelledby="delivery-title" className="rounded-2xl glass p-5 sm:p-6">
            <h2 id="delivery-title" className="text-base font-bold text-ink-900">{pick("ডেলিভারি পদ্ধতি", "Delivery method")}</h2>
            <div className="mt-4 grid gap-3" role="radiogroup" aria-label={pick("ডেলিভারি পদ্ধতি", "Delivery method")}>
              {options.delivery.map((option) => (
                <OptionCard
                  key={option.value}
                  name="deliveryMethod"
                  value={option.value}
                  label={option.label}
                  description={
                    option.value === "standard"
                      ? locale === "en"
                        ? freeDeliveryThreshold === null
                          ? "2–5 working days"
                          : `2–5 working days · Free over ${money(freeDeliveryThreshold)}`
                        : standardDeliveryDescription(freeDeliveryThreshold)
                      : option.description
                  }
                  price={
                    IS_DEMO
                      ? money(checkoutTotals(lines, couponCode, option.value as CheckoutValues["deliveryMethod"], new Date(), freeDeliveryThreshold).shipping)
                      : option.value === deliveryMethod && quote.value
                        ? money(quote.value.shipping)
                        : option.fee !== undefined
                          ? money(option.fee)
                          : undefined
                  }
                  register={form.register}
                  checked={deliveryMethod === option.value}
                />
              ))}
            </div>
          </section>

          <section aria-labelledby="payment-title" className="rounded-2xl glass p-5 sm:p-6">
            <h2 id="payment-title" className="text-base font-bold text-ink-900">{pick("পেমেন্ট পদ্ধতি", "Payment method")}</h2>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2" role="radiogroup" aria-label={pick("পেমেন্ট পদ্ধতি", "Payment method")}>
              {options.payment.map((option) => (
                <PaymentChoice
                  key={option.value}
                  option={option}
                  label={paymentOptionText(option.value, "label", option.label, locale)}
                  description={paymentOptionText(option.value, "description", option.description, locale)}
                  badge={option.advance ? pick("ডেলিভারি চার্জ আগে পাঠাতে হবে", "Delivery charge paid in advance") : undefined}
                  register={form.register}
                  checked={paymentMethod === option.value}
                />
              ))}
            </div>

            {manualWallet && isWalletKey(manualWallet.value) && manualWallet.manual ? (
              <div className="mt-5">
                <WalletPaymentPanel wallet={manualWallet.value} receiver={manualWallet.manual.receiver} amount={totals.total} mode="full" money={money} fields={proofFields} />
              </div>
            ) : null}

            {advanceOption && advanceWallet && isWalletKey(advanceWallet.method) ? (
              <div className="mt-5 space-y-4">
                {advanceDue ? (
                  <>
                    <div className="space-y-2">
                      <p className="text-sm font-semibold text-ink-900">{pick("কোন ওয়ালেটে ডেলিভারি চার্জ পাঠাবেন?", "Which wallet will you send the delivery charge with?")}</p>
                      <AdvanceWalletPicker wallets={advanceOption.wallets} value={advanceWallet.method} onChange={(method) => form.setValue("proofWallet", method)} />
                    </div>
                    <WalletPaymentPanel
                      wallet={advanceWallet.method}
                      receiver={advanceWallet.receiver}
                      amount={totals.shipping}
                      mode="advance"
                      remaining={Math.max(0, totals.total - totals.shipping)}
                      money={money}
                      fields={proofFields}
                    />
                  </>
                ) : (
                  <p className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900" role="status">
                    {!shippingKnown
                      ? pick("ক্যাশ অন ডেলিভারিতে ডেলিভারি চার্জ আগে বিকাশ/নগদ/রকেটে পাঠাতে হয়। ঠিকানা দিলে পরিমাণ ও পাঠানোর নিয়ম এখানে দেখাবে।", "With cash on delivery the delivery charge is sent first by bKash / Nagad / Rocket. Add your address and the amount and steps appear here.")
                      : pick("এই অর্ডারে ডেলিভারি চার্জ নেই, তাই অগ্রিম পাঠাতে হবে না। পুরো টাকা পণ্য হাতে পেয়ে দিন।", "This order has no delivery charge, so nothing to send in advance. Pay the full amount on delivery.")}
                  </p>
                )}
              </div>
            ) : null}

            {IS_DEMO && (paymentMethod === "bkash" || paymentMethod === "nagad") ? (
              <div className="mt-5 rounded-xl bg-white/50 p-4">
                <FormField
                  id="walletNumber"
                  label={pick(`${paymentMethod === "bkash" ? "bKash" : "Nagad"} নম্বর`, `${paymentMethod === "bkash" ? "bKash" : "Nagad"} number`)}
                  required
                  error={form.formState.errors.walletNumber?.message}
                  hint={pick("এটি শুধু সিমুলেশনের জন্য। কোনো টাকা কাটা হবে না।", "This is for simulation only. No money will be taken.")}
                >
                  <Input id="walletNumber" type="tel" inputMode="tel" aria-invalid={Boolean(form.formState.errors.walletNumber)} {...form.register("walletNumber")} />
                </FormField>
              </div>
            ) : null}

            {IS_DEMO && paymentMethod === "card" ? (
              <div className="mt-5 grid gap-4 rounded-xl bg-white/50 p-4 sm:grid-cols-2">
                <p className="text-xs text-ink-600 sm:col-span-2">
                  {pick("কার্ড পেমেন্ট শুধু সিমুলেশন। পূর্ণ কার্ড নম্বর নেওয়া বা সংরক্ষণ করা হয় না।", "Card payment is simulation only. Full card numbers are not taken or stored.")}
                </p>
                <FormField id="cardholderName" label={pick("কার্ডধারীর নাম", "Cardholder name")} required error={form.formState.errors.cardholderName?.message}>
                  <Input id="cardholderName" autoComplete="cc-name" aria-invalid={Boolean(form.formState.errors.cardholderName)} {...form.register("cardholderName")} />
                </FormField>
                <FormField id="cardLast4" label={pick("কার্ডের শেষ ৪ সংখ্যা", "Last 4 digits of card")} required error={form.formState.errors.cardLast4?.message}>
                  <Input id="cardLast4" inputMode="numeric" maxLength={4} aria-invalid={Boolean(form.formState.errors.cardLast4)} {...form.register("cardLast4")} />
                </FormField>
              </div>
            ) : null}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-40">
          <section aria-labelledby="order-summary-title" className="rounded-2xl glass p-5 ">
            <h2 id="order-summary-title" className="text-base font-bold text-ink-900">{pick("অর্ডার সারাংশ", "Order summary")}</h2>
            <ul className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1">
              {lines.map((line) => (
                <li key={line.lineId} className="flex items-start justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="line-clamp-2 font-medium text-ink-800">{line.product.name}</span>
                    {line.optionLabel ? <span className="block text-xs text-ink-500">{line.optionLabel}</span> : null}
                    <span className="text-xs text-ink-500">{fmtCount(line.quantity)} × {money(line.unitPrice)}</span>
                  </span>
                  <span className="font-semibold text-ink-900">{money(line.lineTotal)}</span>
                </li>
              ))}
            </ul>
            <dl className="mt-5 space-y-2 border-t border-ink-100 pt-4 text-sm">
              <div className="flex justify-between"><dt className="text-ink-600">{pick("সাবটোটাল", "Subtotal")}</dt><dd>{money(totals.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-600">{pick("ছাড়", "Discount")}{totals.couponCode ? ` (${totals.couponCode})` : ""}</dt><dd className={totals.discount ? "text-brand-700" : ""}>{totals.discount ? `− ${money(totals.discount)}` : money(0)}</dd></div>
              <div className="flex justify-between"><dt className="text-ink-600">{pick("ডেলিভারি", "Delivery")}</dt><dd className={shippingKnown && totals.shipping === 0 ? "text-brand-700" : ""}>{!shippingKnown ? pick("ঠিকানা দিলে হিসাব হবে", "Calculated once you add an address") : totals.shipping === 0 ? pick("ফ্রি", "Free") : money(totals.shipping)}</dd></div>
              {quote.value?.tax ? <div className="flex justify-between"><dt className="text-ink-600">{pick("ভ্যাট/কর", "VAT / tax")}</dt><dd>{money(quote.value.tax)}</dd></div> : null}
            </dl>
            <div className="mt-4 flex items-center justify-between border-t border-ink-100 pt-4">
              <span className="font-semibold text-ink-900">{pick("মোট", "Total")}</span>
              <span className="text-xl font-bold text-ink-900">{money(totals.total)}</span>
            </div>
            {totals.couponError ? <p className="mt-3 text-xs text-promo-700">{totals.couponError} {pick("— কুপনটি বাদ দেওয়া হয়েছে।", "— the coupon was removed.")}</p> : null}
            {quote.value?.issues.map((issue) => <p key={issue} className="mt-3 text-xs text-promo-700" role="status">{issue}</p>)}
            {quote.error ? <p className="mt-3 text-xs text-danger" role="alert">{quote.error}</p> : null}
          </section>

          <FormError message={form.formState.errors.root?.message} />

          <Button type="submit" data-testid="place-order" disabled={form.formState.isSubmitting || (!IS_DEMO && (quote.loading || Boolean(quote.value?.blocked)))} className="h-12 w-full gap-2 bg-brand-600 text-base text-white hover:bg-brand-700">
            <Lock className="size-4" aria-hidden />
            {form.formState.isSubmitting ? pick("অর্ডার দেওয়া হচ্ছে…", "Placing your order…") : pick(`অর্ডার নিশ্চিত করুন · ${money(totals.total)}`, `Confirm order · ${money(totals.total)}`)}
          </Button>
          <p className="text-center text-xs text-ink-500">{pick("অর্ডার দেওয়ার মাধ্যমে আপনি আমাদের শর্তাবলি মেনে নিচ্ছেন।", "By placing your order you agree to our terms and conditions.")}</p>
        </aside>
      </form>
    </FormProvider>
  );
}

/** A payment method tile: brand mark, name, one-line description and a selected tick. */
function PaymentChoice({
  option,
  label,
  description,
  badge,
  checked,
  register,
}: {
  option: PaymentOption;
  label: string;
  description: string;
  badge?: string;
  checked: boolean;
  register: UseFormRegister<FormValues>;
}) {
  const id = `paymentMethod-${option.value}`;
  return (
    <label
      htmlFor={id}
      className={cn(
        "relative flex cursor-pointer items-center gap-3 rounded-2xl border p-3.5 transition focus-within:ring-2 focus-within:ring-brand-400",
        checked ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-white/70 bg-white/60 backdrop-blur-md hover:border-brand-300",
      )}
    >
      <input id={id} type="radio" value={option.value} className="sr-only" {...register("paymentMethod")} />
      {isWalletKey(option.value) ? <WalletMark wallet={option.value} /> : <PaymentMark kind={option.value === "cod" ? "cod" : "gateway"} />}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink-900">{label}</span>
        <span className="mt-0.5 block text-xs text-ink-600">{description}</span>
        {badge ? <span className="mt-1.5 inline-flex rounded-full bg-promo-100 px-2 py-0.5 text-[11px] font-semibold text-promo-800">{badge}</span> : null}
      </span>
      <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full border", checked ? "border-brand-600 bg-brand-600 text-white" : "border-ink-300 bg-white")}>
        {checked ? <Check className="size-3" /> : null}
      </span>
    </label>
  );
}

interface OptionCardProps {
  name: "deliveryMethod" | "paymentMethod";
  value: string;
  label: string;
  description: string;
  price?: string;
  checked: boolean;
  register: UseFormRegister<FormValues>;
}

function OptionCard({ name, value, label, description, price, checked, register }: OptionCardProps) {
  const id = `${name}-${value}`;
  return (
    <label
      htmlFor={id}
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition",
        checked ? "border-brand-600 bg-brand-50 ring-1 ring-brand-600" : "border-white/70 bg-white/55 backdrop-blur-md hover:border-brand-300",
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


/**
 * Production: server totals for the current address + delivery method (`POST /checkout/quote`), debounced,
 * with superseded requests aborted. Demo: inert (totals are computed locally). `enabled` false (order being placed or
 * placed) drops a pending quote, aborts one in flight and sends none until it is true again.
 */
export function useServerQuote(control: Control<FormValues>, couponCode: string | null, enabled = true) {
  const [division, district, upazila, deliveryMethod] = useWatch({ control, name: ["division", "district", "upazila", "deliveryMethod"] });
  const [state, setState] = useState<{ value: CheckoutQuote | null; loading: boolean; error: string | null }>({ value: null, loading: false, error: null });
  const [nonce, setNonce] = useState(0);
  const latest = useRef(createLatestRequest());

  useEffect(() => {
    if (!enabled) {
      latest.current.abort();
      return;
    }
    if (IS_DEMO || !division || !district || !upazila || !deliveryMethod) return;
    const timer = window.setTimeout(() => {
      setState((prev) => ({ ...prev, loading: true }));
      latest.current
        .run((signal) =>
          callApi(() =>
            checkoutApi.quote({ shippingAddress: { division, district }, shippingMethodId: deliveryMethod, ...(couponCode ? { couponCode } : {}) }, { signal }),
          ),
        )
        .then((value) => setState({ value, loading: false, error: null }))
        .catch((error: unknown) => {
          if (isAbortError(error)) return;
          setState({ value: null, loading: false, error: errorMessage(error) });
        });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [division, district, upazila, deliveryMethod, couponCode, nonce, enabled]);

  useEffect(() => {
    const request = latest.current;
    return () => request.abort();
  }, []);

  return { ...state, refresh: () => setNonce((n) => n + 1) };
}
