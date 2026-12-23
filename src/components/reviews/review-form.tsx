"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { CheckCircle2, Star } from "lucide-react";
import { z } from "@/lib/zod";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, controlClass } from "@/components/forms/form-field";
import { FormError } from "@/components/forms/form-error";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { applyFieldErrors } from "@/lib/api/form-errors";
import { isAbortError } from "@/lib/api/client";
import { reviewsApi } from "@/lib/api/storefront";
import { callApi, errorMessage } from "@/services/backend.service";
import { useAuthStore } from "@/stores/auth-store";
import { ApiError } from "@/types/api";

const schema = z.object({
  rating: z.number().int().min(1, "রেটিং দিন").max(5),
  title: z.string().trim().max(160, "শিরোনামটি অনেক লম্বা"),
  body: z.string().trim().min(10, "রিভিউটি কমপক্ষে ১০ অক্ষরের হতে হবে").max(4000, "রিভিউটি ৪০০০ অক্ষরের বেশি হতে পারবে না"),
});
type ReviewValues = z.infer<typeof schema>;

/**
 * Production only: `POST /products/:slug/reviews`. The API accepts reviews from customers who bought the
 * product (verified purchase) and holds them for moderation, so a submitted review is not shown immediately.
 */
export function ReviewForm({ productSlug, productName }: { productSlug: string; productName: string }) {
  const ready = useAuthReady();
  const signedIn = useAuthStore((s) => s.status === "authenticated");
  const pathname = usePathname();
  const [submitted, setSubmitted] = useState(false);
  const [eligibility, setEligibility] = useState<{ eligible: boolean; reason?: string } | null>(null);

  useEffect(() => {
    if (!ready || !signedIn) return;
    const controller = new AbortController();
    reviewsApi
      .eligibility(productSlug, { signal: controller.signal })
      .then(setEligibility)
      .catch((error: unknown) => {
        // Unknown eligibility: show the form; the API still enforces the rule on submit.
        if (!isAbortError(error)) setEligibility({ eligible: true });
      });
    return () => controller.abort();
  }, [ready, signedIn, productSlug]);
  const form = useForm<ReviewValues>({ resolver: zodResolver(schema), defaultValues: { rating: 0, title: "", body: "" } });
  const errors = form.formState.errors;
  const rating = useWatch({ control: form.control, name: "rating" });

  if (!ready) return null;

  if (!signedIn) {
    return (
      <p className="mt-6 rounded-2xl glass p-5 text-sm text-ink-700">
        পণ্যটি কিনে থাকলে রিভিউ দিতে{" "}
        <Link href={`/login?next=${encodeURIComponent(`${pathname}#reviews`)}`} className="font-semibold text-brand-700 hover:underline">লগইন করুন</Link>।
      </p>
    );
  }

  if (!eligibility) return null;
  if (!eligibility.eligible && !submitted) {
    return (
      <p className="mt-6 rounded-2xl glass p-5 text-sm text-ink-700">
        {eligibility.reason === "ALREADY_REVIEWED" ? "এই পণ্যে আপনি আগেই রিভিউ দিয়েছেন।" : "শুধু যারা পণ্যটি কিনেছেন এবং ডেলিভারি পেয়েছেন তারাই রিভিউ দিতে পারবেন।"}
      </p>
    );
  }

  if (submitted) {
    return (
      <p role="status" className="mt-6 flex items-center gap-2 rounded-2xl glass p-5 text-sm text-ink-700">
        <CheckCircle2 className="size-5 text-brand-600" aria-hidden /> ধন্যবাদ! আপনার রিভিউ জমা হয়েছে, যাচাইয়ের পর প্রকাশিত হবে।
      </p>
    );
  }

  return (
    <form method="post"
      noValidate
      aria-labelledby="review-form-title"
      className="mt-6 space-y-4 rounded-2xl glass p-6"
      onSubmit={form.handleSubmit(async (values) => {
        try {
          await callApi(() => reviewsApi.create(productSlug, { rating: values.rating, body: values.body, ...(values.title ? { title: values.title } : {}) }));
          setSubmitted(true);
        } catch (error) {
          const message =
            error instanceof ApiError && error.status === 403
              ? "শুধু যারা পণ্যটি কিনেছেন এবং ডেলিভারি পেয়েছেন তারাই রিভিউ দিতে পারবেন।"
              : error instanceof ApiError && error.status === 409
                ? "এই পণ্যে আপনি আগেই রিভিউ দিয়েছেন।"
                : errorMessage(error);
          if (!applyFieldErrors(error, form.setError, ["rating", "title", "body"], { comment: "body" })) form.setError("root", { message });
        }
      })}
    >
      <h3 id="review-form-title" className="font-semibold text-ink-900">“{productName}” সম্পর্কে আপনার মতামত</h3>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-ink-800">রেটিং <span className="text-danger">*</span></legend>
        <div className="flex gap-1" role="radiogroup" aria-label="রেটিং">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              aria-label={`${value} তারকা`}
              onClick={() => form.setValue("rating", value, { shouldValidate: true, shouldDirty: true })}
              className="rounded-md p-1 text-promo-500 transition hover:scale-110"
            >
              <Star className={cn("size-6", value <= rating ? "fill-current" : "")} aria-hidden />
            </button>
          ))}
        </div>
        {errors.rating ? <p role="alert" className="mt-1 text-xs font-medium text-danger">{errors.rating.message}</p> : null}
      </fieldset>
      <FormField id="review-title" label="শিরোনাম" error={errors.title?.message} hint="ঐচ্ছিক">
        <Input id="review-title" aria-invalid={Boolean(errors.title)} {...form.register("title")} />
      </FormField>
      <FormField id="review-body" label="রিভিউ" required error={errors.body?.message}>
        <textarea id="review-body" rows={4} className={`${controlClass} h-auto py-2`} aria-invalid={Boolean(errors.body)} {...form.register("body")} />
      </FormField>
      <FormError message={errors.root?.message} />
      <div className="flex justify-end">
        <Button type="submit" disabled={form.formState.isSubmitting} className="bg-brand-600 text-white hover:bg-brand-700">
          {form.formState.isSubmitting ? "পাঠানো হচ্ছে…" : "রিভিউ জমা দিন"}
        </Button>
      </div>
    </form>
  );
}
