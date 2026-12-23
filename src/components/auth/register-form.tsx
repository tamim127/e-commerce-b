"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { bdPhone } from "@/lib/checkout";
import { useAuthStore } from "@/stores/auth-store";
import { IS_DEMO } from "@/config/app-mode";
import { FormError } from "@/components/forms/form-error";
import { applyFieldErrors } from "@/lib/api/form-errors";
import { errorMessage, registerRequest } from "@/services/backend.service";

const schema = z
  .object({
    fullName: z.string().trim().min(2, "পূর্ণ নাম লিখুন").max(80, "নামটি অনেক লম্বা"),
    email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
    phone: bdPhone("সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)"),
    password: z
      .string()
      .min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে")
      .refine((v) => /\d/.test(v) && /\D/.test(v) && v.trim().length === v.length, "পাসওয়ার্ডে অক্ষর ও সংখ্যা থাকতে হবে এবং শুরুতে বা শেষে ফাঁকা থাকা যাবে না"),
    confirmPassword: z.string(),
    terms: z.boolean().refine((v) => v, "শর্তাবলি মেনে নিতে হবে"),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "দুটি পাসওয়ার্ড মিলছে না" });

type RegisterValues = z.infer<typeof schema>;

export function RegisterForm() {
  const router = useRouter();
  const signIn = useAuthStore((s) => s.signIn);
  const setSessionUser = useAuthStore((s) => s.setSessionUser);
  const form = useForm<RegisterValues>({
    resolver: zodResolver(schema),
    defaultValues: { fullName: "", email: "", phone: "", password: "", confirmPassword: "", terms: false },
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async ({ fullName, email, phone, password }) => {
    try {
      const user = await registerRequest({ fullName, email, phone, password });
      if (IS_DEMO) signIn({ fullName: user.fullName, email: user.email, phone });
      else await setSessionUser(user); // the API set the httpOnly session cookie; no credentials are stored here
      toast.success(IS_DEMO ? "ডেমো অ্যাকাউন্ট" : "অ্যাকাউন্ট তৈরি হয়েছে", {
        description: IS_DEMO ? "এটি শুধু এই ব্রাউজারে সংরক্ষিত, প্রকৃত অ্যাকাউন্ট নয়।" : `স্বাগতম, ${user.fullName}। ইমেইল যাচাইয়ের লিংক আপনার ইমেইলে পাঠানো হয়েছে।`,
      });
      router.push("/account");
    } catch (error) {
      if (!applyFieldErrors(error, form.setError, ["fullName", "email", "phone", "password"])) form.setError("root", { message: errorMessage(error) });
    }
  });

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="space-y-4">
      <FormField id="fullName" label="পূর্ণ নাম" required error={errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" aria-invalid={Boolean(errors.fullName)} {...form.register("fullName")} />
      </FormField>
      <FormField id="email" label="ইমেইল" required error={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
      </FormField>
      <FormField id="phone" label="মোবাইল নম্বর" required error={errors.phone?.message}>
        <Input id="phone" type="tel" autoComplete="tel" inputMode="tel" aria-invalid={Boolean(errors.phone)} {...form.register("phone")} />
      </FormField>
      <FormField id="password" label="পাসওয়ার্ড" required error={errors.password?.message} hint="কমপক্ষে ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে">
        <Input id="password" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.password)} {...form.register("password")} />
      </FormField>
      <FormField id="confirmPassword" label="পাসওয়ার্ড নিশ্চিত করুন" required error={errors.confirmPassword?.message}>
        <Input id="confirmPassword" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} {...form.register("confirmPassword")} />
      </FormField>

      <div>
        <label className="flex items-start gap-2.5 text-sm text-ink-700">
          <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" aria-invalid={Boolean(errors.terms)} aria-describedby={errors.terms ? "terms-error" : undefined} {...form.register("terms")} />
          <span>
            আমি <Link href="/terms" className="font-semibold text-brand-700 hover:underline">শর্তাবলি</Link> ও <Link href="/privacy-policy" className="font-semibold text-brand-700 hover:underline">প্রাইভেসি পলিসি</Link> মেনে নিচ্ছি
          </span>
        </label>
        {errors.terms ? <p id="terms-error" role="alert" className="mt-1 text-xs font-medium text-danger">{errors.terms.message}</p> : null}
      </div>

      <FormError message={form.formState.errors.root?.message} />

      <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 w-full bg-brand-600 text-white hover:bg-brand-700">
        {form.formState.isSubmitting ? "তৈরি হচ্ছে…" : "অ্যাকাউন্ট তৈরি করুন"}
      </Button>
    </form>
  );
}
