"use client";

import { useState } from "react";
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

const schema = z.object({ email: z.email("সঠিক ইমেইল ঠিকানা লিখুন") });
type ForgotValues = z.infer<typeof schema>;

export function ForgotPasswordForm() {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const form = useForm<ForgotValues>({ resolver: zodResolver(schema), defaultValues: { email: "" } });

  if (sentTo) {
    return (
      <div className="flex flex-col items-center gap-3 text-center" role="status">
        <CheckCircle2 className="size-10 text-brand-600" aria-hidden />
        <p className="font-semibold text-ink-900">{IS_DEMO ? "ডেমো: কোনো ইমেইল পাঠানো হয়নি" : "রিসেট নির্দেশনা পাঠানো হয়েছে"}</p>
        <p className="text-sm text-ink-600">{IS_DEMO ? "ডেমো মোডে কোনো লিংক পাঠানো হয় না। প্রকৃত সেবা চালু হলে ইমেইলে নির্দেশনা আসবে।" : <><span className="font-medium">{sentTo}</span> ঠিকানায় কোনো অ্যাকাউন্ট থাকলে রিসেট লিংক পাঠানো হয়েছে। লিংকটি সীমিত সময়ের জন্য কার্যকর।</>}</p>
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
      <FormField id="email" label="ইমেইল" required error={form.formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(form.formState.errors.email)} {...form.register("email")} />
      </FormField>
      <FormError message={form.formState.errors.root?.message} />
      <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
        {form.formState.isSubmitting ? "পাঠানো হচ্ছে…" : "রিসেট লিংক পাঠান"}
      </Button>
    </form>
  );
}
