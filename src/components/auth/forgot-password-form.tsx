"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";

const schema = z.object({ email: z.email("সঠিক ইমেইল ঠিকানা লিখুন") });
type ForgotValues = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<ForgotValues>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <CheckCircle2 className="size-10 text-brand-600" aria-hidden />
        <p className="font-semibold text-ink-900">রিসেট নির্দেশনা পাঠানো হয়েছে</p>
        <p className="text-sm text-ink-600"><span className="font-medium">{sentTo}</span> ঠিকানায় একটি লিংক পাঠানো হয়েছে বলে ধরে নেওয়া হচ্ছে (সিমুলেশন)।</p>
      </div>
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit(async ({ email }) => {
        await new Promise((resolve) => setTimeout(resolve, 700)); // simulated request
        setSentTo(email);
      })}
      noValidate
      className="space-y-4"
    >
      <FormField id="email" label="ইমেইল" required error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(form.formState.errors.email)} {...form.register("email")} />
      </FormField>
      <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
        {form.formState.isSubmitting ? "পাঠানো হচ্ছে…" : "রিসেট লিংক পাঠান"}
      </Button>
    </form>
  );
}
