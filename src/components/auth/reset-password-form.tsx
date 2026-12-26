"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { CheckCircle2 } from "lucide-react";
import { z } from "@/lib/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { FormError } from "@/components/forms/form-error";
import { IS_DEMO } from "@/config/app-mode";
import { authApi } from "@/lib/api/storefront";
import { applyFieldErrors } from "@/lib/api/form-errors";
import { BackendUnavailableError, callApi, errorMessage } from "@/services/backend.service";
import { newPasswordSchema, takeTokenFromUrl } from "./password-schema";
import { useLocale } from "@/lib/i18n/use-locale";
import type { Locale } from "@/stores/locale-store";

function buildSchema(locale: Locale) {
  const p = (bn: string, en: string) => (locale === "en" ? en : bn);
  return z
    .object({ password: newPasswordSchema(locale), confirmPassword: z.string() })
    .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: p("দুটি পাসওয়ার্ড মিলছে না", "The two passwords do not match") });
}
type ResetValues = z.infer<ReturnType<typeof buildSchema>>;

/** /reset-password?token=… (link from the reset email). The token is read once and removed from the URL. */
export function ResetPasswordForm() {
  const { locale, pick } = useLocale();
  const schema = useMemo(() => buildSchema(locale), [locale]);
  const params = useSearchParams();
  const [token] = useState(() => takeTokenFromUrl(new URLSearchParams(params.toString())));
  const [done, setDone] = useState(false);
  const form = useForm<ResetValues>({ resolver: zodResolver(schema), defaultValues: { password: "", confirmPassword: "" } });
  const errors = form.formState.errors;

  if (!token) {
    return (
      <div className="space-y-4 text-center" role="alert">
        <p className="font-semibold text-ink-900">{pick("রিসেট লিংকটি সঠিক নয়", "This reset link is not valid")}</p>
        <p className="text-sm text-ink-600">{pick("ইমেইলে পাঠানো সম্পূর্ণ লিংকটি খুলুন, অথবা নতুন লিংকের অনুরোধ করুন।", "Open the full link from the email, or request a new one.")}</p>
        <Button render={<Link href="/forgot-password" />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("নতুন লিংক চান", "Request a new link")}</Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <CheckCircle2 className="size-10 text-brand-600" aria-hidden />
        <p className="font-semibold text-ink-900">{pick("পাসওয়ার্ড পরিবর্তন হয়েছে", "Password changed")}</p>
        <p className="text-sm text-ink-600">{pick("নিরাপত্তার জন্য অন্য সব ডিভাইস থেকে লগআউট করা হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।", "For your security, you have been signed out on all other devices. Sign in with your new password.")}</p>
        <Button render={<Link href="/login" />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("লগইন করুন", "Sign in")}</Button>
      </div>
    );
  }

  return (
    <form method="post"
      noValidate
      className="space-y-4"
      onSubmit={form.handleSubmit(async ({ password }) => {
        try {
          if (IS_DEMO) throw new BackendUnavailableError("demo");
          await callApi(() => authApi.confirmPasswordReset(token, password));
          setDone(true);
        } catch (error) {
          if (!applyFieldErrors(error, form.setError, ["password"])) form.setError("root", { message: errorMessage(error) });
        }
      })}
    >
      <FormField id="password" label={pick("নতুন পাসওয়ার্ড", "New password")} required error={errors.password?.message} hint={pick("কমপক্ষে ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে", "At least 8 characters, mixing letters and numbers")}>
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.password)} {...form.register("password")} />
      </FormField>
      <FormField id="confirmPassword" label={pick("পাসওয়ার্ড নিশ্চিত করুন", "Confirm password")} required error={errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} {...form.register("confirmPassword")} />
      </FormField>
      <FormError message={errors.root?.message} />
      <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
        {form.formState.isSubmitting ? pick("অপেক্ষা করুন…", "Please wait…") : pick("পাসওয়ার্ড পরিবর্তন করুন", "Change password")}
      </Button>
    </form>
  );
}
