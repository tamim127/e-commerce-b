"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { evaluateCoupon } from "@/lib/coupons";
import { useCartStore } from "@/stores/cart-store";
import type { Coupon } from "@/types";

const schema = z.object({
  code: z.string().trim().min(1, "কুপন কোড লিখুন").max(20, "কুপন কোডটি অনেক লম্বা"),
});

type CouponValues = z.infer<typeof schema>;

interface CouponFormProps {
  subtotal: number;
  appliedCoupon?: Coupon;
}

export function CouponForm({ subtotal, appliedCoupon }: CouponFormProps) {
  const setCoupon = useCartStore((s) => s.setCoupon);
  const form = useForm<CouponValues>({ resolver: zodResolver(schema), defaultValues: { code: "" } });
  const error = form.formState.errors.code?.message;

  const onSubmit = form.handleSubmit(({ code }) => {
    const result = evaluateCoupon(code, subtotal, new Date());
    if (!result.ok) {
      form.setError("code", { message: result.error });
      return;
    }
    setCoupon(result.coupon.code);
    form.reset();
    toast.success(`কুপন প্রয়োগ হয়েছে: ${result.coupon.code}`, { description: result.coupon.description });
  });

  return (
    <section aria-labelledby="coupon-title" className="rounded-2xl border border-ink-100 bg-white p-5 shadow-card">
      <h2 id="coupon-title" className="text-base font-bold text-ink-900">কুপন কোড</h2>

      {appliedCoupon ? (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-brand-50 px-3 py-2.5">
          <div className="min-w-0">
            <p className="font-mono text-sm font-bold text-brand-800">{appliedCoupon.code}</p>
            <p className="text-xs text-brand-700">{appliedCoupon.description}</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCoupon(null);
              toast("কুপন সরানো হয়েছে");
            }}
            aria-label={`${appliedCoupon.code} কুপন সরান`}
            className="rounded-lg p-1.5 text-brand-800 transition hover:bg-brand-100"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ) : null}

      <form onSubmit={onSubmit} noValidate className="mt-3 space-y-2">
        <Label htmlFor="coupon-code" className="sr-only">কুপন কোড</Label>
        <div className="flex gap-2">
          <Input
            id="coupon-code"
            placeholder="কুপন কোড লিখুন"
            autoComplete="off"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "coupon-error" : undefined}
            className="h-10 uppercase"
            {...form.register("code")}
          />
          <Button type="submit" variant="outline" className="h-10 px-4">প্রয়োগ</Button>
        </div>
        {error ? <p id="coupon-error" role="alert" className="text-xs font-medium text-danger">{error}</p> : null}
      </form>
    </section>
  );
}
