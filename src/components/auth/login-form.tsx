"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { useAuthStore } from "@/stores/auth-store";
import { IS_DEMO } from "@/config/app-mode";
import { FormError } from "@/components/forms/form-error";
import { applyFieldErrors } from "@/lib/api/form-errors";
import { errorMessage, loginRequest } from "@/services/backend.service";

const schema = z.object({
  email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
  password: z.string().min(6, "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে").refine((v) => v.trim().length > 0, "পাসওয়ার্ড ফাঁকা হতে পারবে না"),
});

type LoginValues = z.infer<typeof schema>;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const signIn = useAuthStore((s) => s.signIn);
  const setSessionUser = useAuthStore((s) => s.setSessionUser);
  const sessionExpired = useAuthStore((s) => s.sessionExpired);
  const form = useForm<LoginValues>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });
  const next = params.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/account";

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    try {
      const user = await loginRequest({ email, password });
      if (IS_DEMO) signIn({ fullName: user.fullName, email: user.email, phone: "" });
      else await setSessionUser(user); // httpOnly session cookie is already set by the API; nothing is stored here
      toast.success(IS_DEMO ? "ডেমো লগইন" : "লগইন সফল হয়েছে", IS_DEMO ? { description: "এটি একটি ডেমো সেশন, প্রকৃত অ্যাকাউন্ট নয়।" } : undefined);
      router.push(safeNext);
    } catch (error) {
      if (!applyFieldErrors(error, form.setError, ["email", "password"])) form.setError("root", { message: errorMessage(error) });
    }
  });

  const errors = form.formState.errors;
  return (
    <form method="post" onSubmit={onSubmit} noValidate className="space-y-4">
      {sessionExpired ? (
        <p role="status" className="rounded-xl bg-promo-50 px-4 py-3 text-sm text-promo-700">আপনার সেশন শেষ হয়েছে। আবার লগইন করুন, আপনার কার্ট সংরক্ষিত আছে।</p>
      ) : null}
      <FormField id="email" label="ইমেইল" required error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
      </FormField>
      <FormField id="password" label="পাসওয়ার্ড" required error={errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={Boolean(errors.password)} {...form.register("password")} />
      </FormField>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-semibold text-brand-700 hover:underline">পাসওয়ার্ড ভুলে গেছেন?</Link>
      </div>
      <FormError message={form.formState.errors.root?.message} />
      <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
        {form.formState.isSubmitting ? "লগইন হচ্ছে…" : "লগইন করুন"}
      </Button>
      {IS_DEMO ? <p className="text-center text-xs text-ink-500">এটি একটি সিমুলেশন। আপনার পাসওয়ার্ড কোথাও পাঠানো বা সংরক্ষণ করা হয় না।</p> : null}
    </form>
  );
}
