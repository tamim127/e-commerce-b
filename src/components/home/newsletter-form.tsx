"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo } from "react";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IS_DEMO } from "@/config/app-mode";
import { useLocale } from "@/lib/i18n/use-locale";
import { errorMessage, newsletterRequest } from "@/services/backend.service";

type NewsletterValues = { email: string };

export function NewsletterFormBody() {
  const { pick } = useLocale();
  const schema = useMemo(
    () =>
      z.object({
        email: z.email(pick("সঠিক ইমেইল ঠিকানা লিখুন", "Enter a valid email address")),
      }),
    [pick],
  );

  const form = useForm<NewsletterValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = form.handleSubmit(async ({ email }) => {
    try {
      await newsletterRequest({ email });
      toast.success(
        IS_DEMO
          ? pick("ডেমো: সাবস্ক্রিপশন সংরক্ষিত হয়নি", "Demo: subscription not saved")
          : pick("নিশ্চিতকরণ ইমেইল পাঠানো হয়েছে", "Confirmation email sent"),
        {
          description: IS_DEMO
            ? pick("ডেমো মোডে কোনো ইমেইল সংরক্ষণ করা হয় না।", "No email is stored in demo mode.")
            : pick(
                `${email} ঠিকানায় পাঠানো ইমেইলের লিংকে ক্লিক করে সাবস্ক্রিপশন নিশ্চিত করুন।`,
                `Click the link in the email we sent to ${email} to confirm your subscription.`,
              ),
        },
      );
      form.reset();
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  const error = form.formState.errors.email?.message ?? form.formState.errors.root?.message;

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="w-full">
      <label htmlFor="newsletter-email" className="sr-only">{pick("ইমেইল ঠিকানা", "Email address")}</label>
      <div className="flex gap-2">
        <Input
          id="newsletter-email"
          data-testid="newsletter-email"
          type="email"
          autoComplete="email"
          placeholder={pick("আপনার ইমেইল", "Your email")}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "newsletter-error" : undefined}
          className="h-11 border-white/10 bg-white/10 text-white placeholder:text-ink-400"
          {...form.register("email")}
        />
        <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 bg-promo-700 px-6 text-white hover:bg-promo-800">
          {form.formState.isSubmitting ? pick("অপেক্ষা করুন…", "Please wait…") : pick("সাবস্ক্রাইব", "Subscribe")}
        </Button>
      </div>
      {error ? <p id="newsletter-error" role="alert" className="mt-2 text-sm text-promo-300">{error}</p> : null}
    </form>
  );
}
