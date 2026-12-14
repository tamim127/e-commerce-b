"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { BD_PHONE } from "@/lib/checkout";
import { useAuthStore } from "@/stores/auth-store";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { SectionHeading } from "@/components/shared/section-heading";

const schema = z.object({
  fullName: z.string().trim().min(2, "পূর্ণ নাম লিখুন"),
  email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
  phone: z.string().trim().regex(BD_PHONE, "সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)"),
});

type ProfileValues = z.infer<typeof schema>;

export function ProfileForm() {
  const hydrated = useIsHydrated();
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  if (!hydrated || !user) return <LoadingSkeleton className="h-96" />;
  return <ProfileFormInner key={user.id} defaults={{ fullName: user.fullName, email: user.email, phone: user.phone }} onSave={updateProfile} />;
}

function ProfileFormInner({ defaults, onSave }: { defaults: ProfileValues; onSave: (v: ProfileValues) => void }) {
  const form = useForm<ProfileValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const errors = form.formState.errors;

  return (
    <div className="space-y-6">
      <SectionHeading title="প্রোফাইল" subtitle="আপনার ব্যক্তিগত তথ্য হালনাগাদ করুন" />
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          onSave(values);
          form.reset(values);
          toast.success("প্রোফাইল হালনাগাদ হয়েছে");
        })}
        className="max-w-xl space-y-4 rounded-2xl border border-ink-100 bg-white p-6 shadow-card"
      >
        <FormField id="fullName" label="পূর্ণ নাম" required error={errors.fullName?.message}>
          <Input id="fullName" autoComplete="name" aria-invalid={Boolean(errors.fullName)} {...form.register("fullName")} />
        </FormField>
        <FormField id="email" label="ইমেইল" required error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
        </FormField>
        <FormField id="phone" label="মোবাইল নম্বর" required error={errors.phone?.message}>
          <Input id="phone" type="tel" autoComplete="tel" aria-invalid={Boolean(errors.phone)} {...form.register("phone")} />
        </FormField>
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="outline" onClick={() => form.reset(defaults)} disabled={!form.formState.isDirty}>বাতিল</Button>
          <Button type="submit" disabled={!form.formState.isDirty} className="bg-brand-600 text-white hover:bg-brand-700">সংরক্ষণ করুন</Button>
        </div>
      </form>
    </div>
  );
}
