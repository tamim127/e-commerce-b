"use client";

import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { IS_DEMO } from "@/config/app-mode";
import { FormError } from "@/components/forms/form-error";
import { errorMessage, passwordResetRequest } from "@/services/backend.service";
import { useLocale } from "@/lib/i18n/use-locale";
import type { Locale } from "@/stores/locale-store";

function buildSchema(locale: Locale) {
  const p = (bn: string, en: string) => (locale === "en" ? en : bn);
  return z.object({ email: z.email(p("সঠিক ইমেইল ঠিকানা লিখুন", "Enter a valid email address")) });
}
type ForgotValues = z.infer<ReturnType<typeof buildSchema>>;

export function ForgotPasswordForm() {
  const { locale, pick } = useLocale();
  const schema = useMemo(() => buildSchema(locale), [locale]);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<ForgotValues>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <CheckCircle2 className="size-10 text-brand-600" aria-hidden />
        <p className="font-semibold text-ink-900">{IS_DEMO ? pick("ডেমো: কোনো ইমেইল পাঠানো হয়নি", "Demo: no email was sent") : pick("রিসেট নির্দেশনা পাঠানো হয়েছে", "Reset instructions sent")}</p>
        <p className="text-sm text-ink-600">{IS_DEMO ? pick("ডেমো মোডে কোনো লিংক পাঠানো হয় না। প্রকৃত সেবা চালু হলে ইমেইলে নির্দেশনা আসবে।", "Demo mode does not send any link. Once the live service is on, instructions will arrive by email.") : locale === "en" ? <>If an account exists for <span className="font-medium">{sentTo}</span>, a reset link has been sent. The link is valid for a limited time.</> : <><span className="font-medium">{sentTo}</span> ঠিকানায় কোনো অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হয়েছে। লিংকটি সীমিত সময়ের জন্য কার্যকর।</>}</p>
      </div>
    );
  }

  return (
    <form method="post"
      onSubmit={form.handleSubmit(async ({ email }) => {
        try {
          await passwordResetRequest({ email });
          setSentTo(email);
        } catch (error) {
          form.setError("root", { message: errorMessage(error) });
        }
      })}
      noValidate
      className="space-y-4"
    >
      <FormField id="email" label={pick("ইমেইল", "Email")} required error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(form.formState.errors.email)} {...form.register("email")} />
      </FormField>
      <FormError message={form.formState.errors.root?.message} />
      <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
        {form.formState.isSubmitting ? pick("পাঠানো হচ্ছে…", "Sending…") : pick("রিসেট লিংক পাঠান", "Send reset link")}
      </Button>
    </form>
  );
}
