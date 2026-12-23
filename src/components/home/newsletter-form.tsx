"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { IS_DEMO } from "@/config/app-mode";
import { errorMessage, newsletterRequest } from "@/services/backend.service";

const schema = z.object({
  email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
});

type NewsletterValues = z.infer<typeof schema>;

export function NewsletterFormBody() {
  const form = useForm<NewsletterValues>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = form.handleSubmit(async ({ email }) => {
    try {
      await newsletterRequest({ email });
      toast.success(IS_DEMO ? "ডেমো: সাবস্ক্রিপশন সংরক্ষিত হয়নি" : "নিশ্চিতকরণ ইমেইল পাঠানো হয়েছে", { description: IS_DEMO ? "ডেমো মোডে কোনো ইমেইল সংরক্ষণ করা হয় না।" : `${email} ঠিকানায় পাঠানো ইমেইলের লিংকে ক্লিক করে সাবস্ক্রিপশন নিশ্চিত করুন।` });
      form.reset();
    } catch (error) {
      form.setError("root", { message: errorMessage(error) });
    }
  });

  const error = form.formState.errors.email?.message ?? form.formState.errors.root?.message;

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="w-full">
      <label htmlFor="newsletter-email" className="sr-only">ইমেইল ঠিকানা</label>
      <div className="flex gap-2">
        <Input
          id="newsletter-email"
          data-testid="newsletter-email"
          type="email"
          autoComplete="email"
          placeholder="আপনার ইমেইল"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "newsletter-error" : undefined}
          className="h-11 border-white/10 bg-white/10 text-white placeholder:text-ink-400"
          {...form.register("email")}
        />
        <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 bg-promo-700 px-6 text-white hover:bg-promo-800">
          {form.formState.isSubmitting ? "অপেক্ষা করুন…" : "সাবস্ক্রাইব"}
        </Button>
      </div>
      {error ? <p id="newsletter-error" role="alert" className="mt-2 text-sm text-promo-300">{error}</p> : null}
    </form>
  );
}
