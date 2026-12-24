"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { bdPhone } from "@/lib/checkout";
import { useAuthStore } from "@/stores/auth-store";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { FormError } from "@/components/forms/form-error";
import { applyFieldErrors } from "@/lib/api/form-errors";
import { errorMessage } from "@/services/backend.service";
import { SectionHeading } from "@/components/shared/section-heading";

const schema = z.object({
  fullName: z.string().trim().min(2, "পূর্ণ নাম লিখুন").max(80, "নামটি অনেক লম্বা"),
  email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
  phone: bdPhone("সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)"),
  /** Needed only when the email changes (re-authentication, enforced by the API too). */
  currentPassword: z.string().max(128).optional(),
});

type ProfileValues = z.infer<typeof schema>;

export function ProfileForm() {
  const hydrated = useAuthReady();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  if (!hydrated || !user) return <LoadingSkeleton className="h-96" />;
  return <ProfileFormInner key={user.id} defaults={{ fullName: user.fullName, email: user.email, phone: user.phone }} onSave={updateProfile} />;
}

function ProfileFormInner({ defaults, onSave }: { defaults: ProfileValues; onSave: (v: ProfileValues) => Promise<void> }) {
  const form = useForm<ProfileValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const errors = form.formState.errors;
  const typedEmail = useWatch({ control: form.control, name: "email" });
  const emailChanged = (typedEmail ?? "").trim().toLowerCase() !== defaults.email.trim().toLowerCase();

  return (
    <div className="space-y-6">
      <SectionHeading title="প্রোফাইল" subtitle="আপনার ব্যক্তিগত তথ্য হালনাগাদ করুন" />
      <form method="post"
        noValidate
        onSubmit={form.handleSubmit(async (values) => {
          if (emailChanged && !values.currentPassword) {
            form.setError("currentPassword", { message: "ইমেইল বদলাতে বর্তমান পাসওয়ার্ড দিন" });
            return;
          }
          try {
            await onSave(values);
            form.reset({ fullName: values.fullName, email: values.email, phone: values.phone });
            toast.success("প্রোফাইল হালনাগাদ হয়েছে");
          } catch (error) {
            if (!applyFieldErrors(error, form.setError, ["fullName", "email", "phone", "currentPassword"])) form.setError("root", { message: errorMessage(error) });
          }
        })}
        className="max-w-xl space-y-4 rounded-2xl glass p-6 "
      >
        <FormField id="fullName" label="পূর্ণ নাম" required error={errors.fullName?.message}>
          <Input id="fullName" autoComplete="name" aria-invalid={Boolean(errors.fullName)} {...form.register("fullName")} />
        </FormField>
        <FormField id="email" label="ইমেইল" required error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
        </FormField>
        {emailChanged ? (
          <FormField id="currentPassword" label="বর্তমান পাসওয়ার্ড" required error={errors.currentPassword?.message}>
            <Input id="currentPassword" type="password" autoComplete="current-password" aria-invalid={Boolean(errors.currentPassword)} {...form.register("currentPassword")} />
          </FormField>
        ) : null}
        <FormField id="phone" label="মোবাইল নম্বর" required error={errors.phone?.message}>
          <Input id="phone" type="tel" autoComplete="tel" aria-invalid={Boolean(errors.phone)} {...form.register("phone")} />
        </FormField>
        <FormError message={errors.root?.message} />
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={() => form.reset(defaults)} disabled={!form.formState.isDirty}>বাতিল</Button>
          <Button type="submit" disabled={!form.formState.isDirty || form.formState.isSubmitting} className="bg-brand-600 text-white hover:bg-brand-700">সংরক্ষণ করুন</Button>
        </div>
      </form>
    </div>
  );
}
