"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { useAuthStore } from "@/stores/auth-store";

const schema = z.object({
  email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
  password: z.string().min(6, "পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে"),
});

type LoginValues = z.infer<typeof schema>;

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const signIn = useAuthStore((s) => s.signIn);
  const form = useForm<LoginValues>({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });
  const next = params.get("next");
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/account";

  const onSubmit = form.handleSubmit(async ({ email }) => {
    await new Promise((resolve) => setTimeout(resolve, 700)); // simulated request
    const name = email.split("@")[0].replace(/[._-]+/g, " ");
    signIn({ fullName: name, email, phone: "" });
    toast.success("লগইন সফল হয়েছে");
    router.push(safeNext);
  });

  const errors = form.formState.errors;
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <FormField id="email" label="ইমেইল" required error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
      </FormField>
      <FormField id="password" label="পাসওয়ার্ড" required error={errors.password?.message}>
        <Input id="password" type="password" autoComplete="current-password" aria-invalid={Boolean(errors.password)} {...form.register("password")} />
      </FormField>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm font-semibold text-brand-700 hover:underline">পাসওয়ার্ড ভুলে গেছেন?</Link>
      </div>
      <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
        {form.formState.isSubmitting ? "লগইন হচ্ছে…" : "লগইন করুন"}
      </Button>
      <p className="text-center text-xs text-ink-500">এটি একটি সিমুলেশন। আপনার পাসওয়ার্ড কোথাও পাঠানো বা সংরক্ষণ করা হয় না।</p>
    </form>
  );
}
