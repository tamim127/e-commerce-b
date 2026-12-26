"use client";

import { useMemo } from "react";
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
import { useLocale } from "@/lib/i18n/use-locale";
import type { Locale } from "@/stores/locale-store";

/** Values are sent to the backend as they are (Bengali); the labels are shown in the active language. */
const SUBJECTS = ["অর্ডার সংক্রান্ত", "পণ্য সম্পর্কে প্রশ্ন", "রিটার্ন ও রিফান্ড", "পেমেন্ট সমস্যা", "অন্যান্য"] as const;
const SUBJECT_LABELS: Record<(typeof SUBJECTS)[number], { bn: string; en: string }> = {
  "অর্ডার সংক্রান্ত": { bn: "অর্ডার সংক্রান্ত", en: "Order related" },
  "পণ্য সম্পর্কে প্রশ্ন": { bn: "পণ্য সম্পর্কে প্রশ্ন", en: "Product question" },
  "রিটার্ন ও রিফান্ড": { bn: "রিটার্ন ও রিফান্ড", en: "Returns & refunds" },
  "পেমেন্ট সমস্যা": { bn: "পেমেন্ট সমস্যা", en: "Payment issue" },
  "অন্যান্য": { bn: "অন্যান্য", en: "Other" },
};

function buildSchema(locale: Locale) {
  const p = (bn: string, en: string) => (locale === "en" ? en : bn);
  return z.object({
    name: z.string().trim().min(2, p("নাম লিখুন", "Enter your name")).max(80, p("নামটি অনেক লম্বা", "Name is too long")),
    email: z.email(p("সঠিক ইমেইল ঠিকানা লিখুন", "Enter a valid email address")),
    phone: z.string().trim().transform(normalizePhone).refine((v) => v === "" || BD_PHONE.test(v), p("সঠিক মোবাইল নম্বর লিখুন অথবা খালি রাখুন", "Enter a valid mobile number or leave it blank")),
    subject: z.enum(SUBJECTS, { message: p("একটি বিষয় বেছে নিন", "Choose a subject") }),
    message: z.string().trim().min(10, p("বার্তাটি কমপক্ষে ১০ অক্ষরের হতে হবে", "Message must be at least 10 characters")).max(1000, p("বার্তাটি ১০০০ অক্ষরের বেশি হতে পারবে না", "Message cannot be longer than 1000 characters")),
  });
}

type ContactValues = z.infer<ReturnType<typeof buildSchema>>;

export function ContactForm() {
  const { locale, pick } = useLocale();
  const schema = useMemo(() => buildSchema(locale), [locale]);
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
          toast.success(
            IS_DEMO ? pick("ডেমো: বার্তা পাঠানো হয়নি", "Demo: message was not sent") : pick("বার্তা পাঠানো হয়েছে", "Message sent"),
            { description: IS_DEMO ? pick("ডেমো মোডে কোনো বার্তা কোথাও পাঠানো হয় না।", "Demo mode does not send messages anywhere.") : pick("আমরা ২৪ ঘণ্টার মধ্যে উত্তর দেওয়ার চেষ্টা করব।", "We will try to reply within 24 hours.") },
          );
          form.reset();
        } catch (error) {
          if (!applyFieldErrors(error, form.setError, ["name", "email", "phone", "subject", "message"])) form.setError("root", { message: errorMessage(error) });
        }
      })}
      className="space-y-4 rounded-2xl glass p-6 sm:p-8"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormField id="name" label={pick("আপনার নাম", "Your name")} required error={errors.name?.message}>
          <Input id="name" autoComplete="name" aria-invalid={Boolean(errors.name)} {...form.register("name")} />
        </FormField>
        <FormField id="email" label={pick("ইমেইল", "Email")} required error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={Boolean(errors.email)} {...form.register("email")} />
        </FormField>
        <FormField id="phone" label={pick("মোবাইল নম্বর", "Mobile number")} error={errors.phone?.message} hint={pick("ঐচ্ছিক", "Optional")}>
          <Input id="phone" type="tel" autoComplete="tel" aria-invalid={Boolean(errors.phone)} {...form.register("phone")} />
        </FormField>
        <FormField id="subject" label={pick("বিষয়", "Subject")} required error={errors.subject?.message}>
          <select id="subject" className={controlClass} aria-invalid={Boolean(errors.subject)} defaultValue="" {...form.register("subject")}>
            <option value="" disabled>{pick("একটি বিষয় বেছে নিন", "Choose a subject")}</option>
            {SUBJECTS.map((s) => (
              <option key={s} value={s}>{pick(SUBJECT_LABELS[s].bn, SUBJECT_LABELS[s].en)}</option>
            ))}
          </select>
        </FormField>
      </div>
      <FormField id="message" label={pick("বার্তা", "Message")} required error={errors.message?.message}>
        <textarea id="message" rows={5} className={`${controlClass} h-auto py-2`} aria-invalid={Boolean(errors.message)} {...form.register("message")} />
      </FormField>
      <div className="flex justify-end">
        <FormError message={form.formState.errors.root?.message} />
        <Button type="submit" disabled={form.formState.isSubmitting} className="h-11 bg-brand-600 px-6 text-white hover:bg-brand-700">
          {form.formState.isSubmitting ? pick("পাঠানো হচ্ছে…", "Sending…") : pick("বার্তা পাঠান", "Send message")}
        </Button>
      </div>
    </form>
  );
}
