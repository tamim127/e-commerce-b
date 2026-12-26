"use client";

import { useEffect, useMemo, useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { evaluateCoupon } from "@/lib/coupons";
import { couponWalletApi } from "@/lib/api/features-a08";
import { IS_DEMO } from "@/config/app-mode";
import { ApiError } from "@/types/api";
import { callApi, errorMessage } from "@/services/backend.service";
import { useCartStore } from "@/stores/cart-store";
import { useLocale } from "@/lib/i18n/use-locale";
import type { Coupon } from "@/types";

/** Set when the shopper removes a coupon in this tab, so the best-coupon auto-apply does not put it back. */
const AUTO_OFF_KEY = "kb_coupon_auto_off";

// Validation messages in the active language; built per locale so the form errors follow the language switch.
function couponSchema(locale: "bn" | "en") {
  return z.object({
    code: z
      .string()
      .trim()
      .min(1, locale === "en" ? "Enter a coupon code" : "কুপন কোড লিখুন")
      .max(20, locale === "en" ? "This coupon code is too long" : "কুপন কোডটি অনেক লম্বা"),
  });
}

type CouponValues = { code: string };

interface CouponFormProps {
  subtotal: number;
  appliedCoupon?: Coupon;
}

export function CouponForm({ subtotal, appliedCoupon }: CouponFormProps) {
  const { locale, pick } = useLocale();
  const schema = useMemo(() => couponSchema(locale), [locale]);
  const setCoupon = useCartStore((s) => s.setCoupon);
  const applyCoupon = useCartStore((s) => s.applyCoupon);
  const removeCoupon = useCartStore((s) => s.removeCoupon);
  const form = useForm<CouponValues>({ resolver: zodResolver(schema), defaultValues: { code: "" } });
  const autoTried = useRef(false);

  // Feature #15: when no coupon is applied, the server picks the best one for this cart and it is applied once.
  useEffect(() => {
    if (IS_DEMO || appliedCoupon || autoTried.current) return;
    autoTried.current = true;
    try {
      if (sessionStorage.getItem(AUTO_OFF_KEY)) return;
    } catch {
      // Storage blocked: auto-apply still runs once per page view.
    }
    void couponWalletApi.best().then(async (best) => {
      if (!best?.code) return;
      try {
        const cart = await applyCoupon(best.code);
        toast.success(pick(`সেরা কুপন প্রয়োগ হয়েছে: ${cart.couponCode ?? best.code}`, `Best coupon applied: ${cart.couponCode ?? best.code}`), cart.couponDescription ? { description: cart.couponDescription } : undefined);
      } catch {
        // Not applicable after all: the shopper can still type a code.
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per mount; applyCoupon is a stable store action
  }, [appliedCoupon]);
  const error = form.formState.errors.code?.message;

  const onSubmit = form.handleSubmit(async ({ code }) => {
    if (!IS_DEMO) {
      // Production: the API validates the coupon against the server cart (COUPON_INVALID -> field message).
      try {
        const cart = await callApi(() => applyCoupon(code));
        form.reset();
        toast.success(pick(`কুপন প্রয়োগ হয়েছে: ${cart.couponCode ?? code.toUpperCase()}`, `Coupon applied: ${cart.couponCode ?? code.toUpperCase()}`), cart.couponDescription ? { description: cart.couponDescription } : undefined);
      } catch (error) {
        form.setError("code", { message: error instanceof ApiError ? error.message : errorMessage(error) });
      }
      return;
    }
    const result = evaluateCoupon(code, subtotal, new Date(), locale);
    if (!result.ok) {
      form.setError("code", { message: result.error });
      return;
    }
    setCoupon(result.coupon.code);
    form.reset();
    toast.success(pick(`কুপন প্রয়োগ হয়েছে: ${result.coupon.code}`, `Coupon applied: ${result.coupon.code}`), { description: result.coupon.description });
  });

  return (
    <section aria-labelledby="coupon-title" className="rounded-2xl glass p-5 ">
      <h2 id="coupon-title" className="text-base font-bold text-ink-900">{pick("কুপন কোড", "Coupon code")}</h2>

      {appliedCoupon ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-brand-50 px-3 py-2.5">
          <div className="min-w-0">
            <p className="font-mono text-sm font-bold text-brand-800">{appliedCoupon.code}</p>
            <p className="text-xs text-brand-700">{appliedCoupon.description}</p>
          </div>
          <button
            type="button"
            onClick={async () => {
              try {
                sessionStorage.setItem(AUTO_OFF_KEY, "1");
              } catch {
                // Storage blocked: nothing to remember.
              }
              if (IS_DEMO) setCoupon(null);
              else {
                try {
                  await callApi(() => removeCoupon());
                } catch (error) {
                  toast.error(errorMessage(error));
                  return;
                }
              }
              toast(pick("কুপন সরানো হয়েছে", "Coupon removed"));
            }}
            aria-label={pick(`${appliedCoupon.code} কুপন সরান`, `Remove coupon ${appliedCoupon.code}`)}
            className="rounded-lg p-1.5 text-brand-800 transition hover:bg-brand-100"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}

      <form method="post" onSubmit={onSubmit} noValidate className="mt-3 space-y-2">
        <Label htmlFor="coupon-code" className="sr-only">{pick("কুপন কোড", "Coupon code")}</Label>
        <div className="flex gap-2">
          <Input
            id="coupon-code"
            placeholder={pick("কুপন কোড লিখুন", "Enter coupon code")}
            autoComplete="off"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "coupon-error" : undefined}
            className="h-10 uppercase"
            {...form.register("code")}
          />
          <Button type="submit" variant="outline" disabled={form.formState.isSubmitting} className="h-10 px-4">{pick("প্রয়োগ", "Apply")}</Button>
        </div>
        {error ? <p id="coupon-error" role="alert" className="text-xs font-medium text-danger">{error}</p> : null}
      </form>
    </section>
  );
}
