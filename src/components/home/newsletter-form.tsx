"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const schema = z.object({
  email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
});

type NewsletterValues = z.infer<typeof schema>;

export function NewsletterForm() {
  const form = useForm<NewsletterValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = form.handleSubmit(async ({ email }) => {
    // Simulated subscription; replace with a real API call in the backend phase.
    await new Promise((resolve) => setTimeout(resolve, 600));
    toast.success("সাবস্ক্রিপশন সফল হয়েছে", { description: `${email} ঠিকানায় অফার পাঠানো হবে।` });
    form.reset();
  });

  const error = form.formState.errors.email?.message;

  return (
    <section aria-labelledby="newsletter-title" className="container-page mt-12 mb-4">
      <div className="flex flex-col gap-6 rounded-3xl bg-ink-900 p-7 text-white sm:p-10 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-brand-600">
            <Mail className="size-6" aria-hidden />
          </span>
          <div>
            <h2 id="newsletter-title" className="text-xl font-bold">নতুন অফারের খবর পান</h2>
            <p className="mt-1 text-sm text-ink-300">সাপ্তাহিক ডিল ও নতুন পণ্যের আপডেট পেতে ইমেইল দিন।</p>
          </div>
        </div>
        <form onSubmit={onSubmit} noValidate className="w-full md:max-w-md">
          <label htmlFor="newsletter-email" className="sr-only">ইমেইল ঠিকানা</label>
          <div className="flex gap-2">
            <Input
              id="newsletter-email"
              type="email"
              autoComplete="email"
              placeholder="আপনার ইমেইল"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "newsletter-error" : undefined}
              className="h-11 border-white/10 bg-white/10 text-white placeholder:text-ink-400"
              {...form.register("email")}
            />
            <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 bg-promo-500 px-6 text-white hover:bg-promo-600">
              {form.formState.isSubmitting ? "অপেক্ষা করুন…" : "সাবস্ক্রাইব"}
            </Button>
          </div>
          {error ? <p id="newsletter-error" role="alert" className="mt-2 text-sm text-promo-300">{error}</p> : null}
        </form>
      </div>
    </section>
  );
}
