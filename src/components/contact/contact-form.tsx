"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField, controlClass } from "@/components/forms/form-field";
import { BD_PHONE, normalizePhone } from "@/lib/checkout";
import { IS_DEMO } from "@/config/app-mode";
import { FormError } from "@/components/forms/form-error";
import { applyFieldErrors } from "@/lib/api/form-errors";
import { errorMessage, contactRequest } from "@/services/backend.service";

const SUBJECTS = ["অর্ডার সংক্রান্ত", "পণ্য সম্পর্কে প্রশ্ন", "রিটার্ন ও রিফান্ড", "পেমেন্ট সমস্যা", "অন্যান্য"] as const;

const schema = z.object({
  name: z.string().trim().min(2, "নাম লিখুন").max(80, "নামটি অনেক লম্বা"),
  email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
  phone: z.string().trim().transform(normalizePhone).refine((v) => v === "" || BD_PHONE.test(v), "সঠিক মোবাইল নম্বর লিখুন অথবা খালি রাখুন"),
  subject: z.enum(SUBJECTS, { message: "একটি বিষয় বেছে নিন" }),
  message: z.string().trim().min(10, "বার্তাটি কমপক্ষে ১০ অক্ষরের হতে হবে").max(1000, "বার্তাটি ১০০০ অক্ষরের বেশি হতে পারবে না"),
});

type ContactValues = z.infer<typeof schema>;

export function ContactForm() {
  const form = useForm<ContactValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", email: "", phone: "", subject: undefined, message: "" },
  });
  const errors = form.formState.errors;

  return (
    <form method="post"
      noValidate
      onSubmit={form.handleSubmit(async (values) => {
        try {
          await contactRequest(values);
          toast.success(IS_DEMO ? "ডেমো: বার্তা পাঠানো হয়নি" : "বার্তা পাঠানো হয়েছে", { description: IS_DEMO ? "ডেমো মোডে কোনো বার্তা কোথাও পাঠানো হয় না।" : "আমরা ২৪ ঘণ্টার মধ্যে উত্তর দেওয়ার চেষ্টা করব।" });
          form.reset();
        } catch (error) {
          if (!applyFieldErrors(error, form.setError, ["name", "email", "phone", "subject", "message"])) form.setError("root", { message: errorMessage(error) });
        }
      })}
      className="space-y-4 rounded-2xl glass p-6 sm:p-8"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="name" label="আপনার নাম" required error={errors.name?.message}>
          <Input id="name" autoComplete="name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
        </FormField>
        <FormField id="email" label="ইমেইল" required error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
        </FormField>
        <FormField id="phone" label="মোবাইল নম্বর" error={errors.phone?.message} hint="ঐচ্ছিক">
          <Input id="phone" type="tel" autoComplete="tel" aria-invalid={Boolean(errors.phone)} {...form.register("phone")} />
        </FormField>
        <FormField id="subject" label="বিষয়" required error={errors.subject?.message}>
          <select id="subject" className={controlClass} aria-invalid={Boolean(errors.subject)} defaultValue="" {...form.register("subject")}>
            <option value="" disabled>একটি বিষয় বেছে নিন</option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </FormField>
      </div>
      <FormField id="message" label="বার্তা" required error={errors.message?.message}>
        <textarea id="message" rows={5} className={`${controlClass} h-auto py-2`} aria-invalid={Boolean(errors.message)} {...form.register("message")} />
      </FormField>
      <div className="flex justify-end">
        <FormError message={form.formState.errors.root?.message} />
        <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 bg-brand-600 px-6 text-white hover:bg-brand-700">
          {form.formState.isSubmitting ? "পাঠানো হচ্ছে…" : "বার্তা পাঠান"}
        </Button>
      </div>
    </form>
  );
}
