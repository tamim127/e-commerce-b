"use client";

import Link from "next/link";
import { useState } from "react";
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

const schema = z
  .object({ password: newPasswordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "দুটি পাসওয়ার্ড মিলছে না" });
type ResetValues = z.infer<typeof schema>;

/** /reset-password?token=… (link from the reset email). The token is read once and removed from the URL. */
export function ResetPasswordForm() {
  const params = useSearchParams();
  const [token] = useState(() => takeTokenFromUrl(new URLSearchParams(params.toString())));
  const [done, setDone] = useState(false);
  const form = useForm<ResetValues>({ resolver: zodResolver(schema), defaultValues: { password: "", confirmPassword: "" } });
  const errors = form.formState.errors;

  if (!token) {
    return (
      <div className="space-y-4 text-center" role="alert">
        <p className="font-semibold text-ink-900">রিসেট লিংকটি সঠিক নয়</p>
        <p className="text-sm text-ink-600">ইমেইলে পাঠানো সম্পূর্ণ লিংকটি খুলুন, অথবা নতুন লিংকের অনুরোধ করুন।</p>
        <Button render={<Link href="/forgot-password" />} className="bg-brand-600 text-white hover:bg-brand-700">নতুন লিংক চান</Button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <CheckCircle2 className="size-10 text-brand-600" aria-hidden />
        <p className="font-semibold text-ink-900">পাসওয়ার্ড পরিবর্তন হয়েছে</p>
        <p className="text-sm text-ink-600">নিরাপত্তার জন্য অন্য সব ডিভাইস থেকে লগআউট করা হয়েছে। নতুন পাসওয়ার্ড দিয়ে লগইন করুন।</p>
        <Button render={<Link href="/login" />} className="bg-brand-600 text-white hover:bg-brand-700">লগইন করুন</Button>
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
      <FormField id="password" label="নতুন পাসওয়ার্ড" required error={errors.password?.message} hint="কমপক্ষে ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে">
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.password)} {...form.register("password")} />
      </FormField>
      <FormField id="confirmPassword" label="পাসওয়ার্ড নিশ্চিত করুন" required error={errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} {...form.register("confirmPassword")} />
      </FormField>
      <FormError message={errors.root?.message} />
      <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
        {form.formState.isSubmitting ? "অপেক্ষা করুন…" : "পাসওয়ার্ড পরিবর্তন করুন"}
      </Button>
    </form>
  );
}
