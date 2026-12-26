"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { MonitorSmartphone } from "lucide-react";
import { z } from "@/lib/zod";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/forms/form-field";
import { FormError } from "@/components/forms/form-error";
import { SectionHeading } from "@/components/shared/section-heading";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { newPasswordSchema } from "@/components/auth/password-schema";
import { useConfirmClick } from "@/hooks/use-confirm-click";
import { applyFieldErrors } from "@/lib/api/form-errors";
import type { AccountSession } from "@/lib/api/mappers";
import { authApi } from "@/lib/api/storefront";
import { callApi, errorMessage } from "@/services/backend.service";
import { useLocale } from "@/lib/i18n/use-locale";
import type { Locale } from "@/stores/locale-store";
import { dateText } from "./locale-format";

function buildSchema(locale: Locale) {
  const p = (bn: string, en: string) => (locale === "en" ? en : bn);
  return z
    .object({ currentPassword: z.string().min(1, p("বর্তমান পাসওয়ার্ড লিখুন", "Enter your current password")), newPassword: newPasswordSchema(locale), confirmPassword: z.string() })
    .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: p("দুটি পাসওয়ার্ড মিলছে না", "The two passwords do not match") })
    .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: p("নতুন পাসওয়ার্ড বর্তমানটির থেকে আলাদা হতে হবে", "New password must be different from the current one") });
}
type PasswordValues = z.infer<ReturnType<typeof buildSchema>>;

/** Production only: POST /auth/change-password. */
export function ChangePasswordForm() {
  const { locale, pick } = useLocale();
  const schema = useMemo(() => buildSchema(locale), [locale]);
  const form = useForm<PasswordValues>({ resolver: zodResolver(schema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });
  const errors = form.formState.errors;
  return (
    <div className="space-y-6">
      <SectionHeading title={pick("পাসওয়ার্ড পরিবর্তন", "Change password")} subtitle={pick("নিয়মিত পাসওয়ার্ড পরিবর্তন আপনার অ্যাকাউন্ট নিরাপদ রাখে", "Changing your password regularly keeps your account safe")} />
      <form method="post"
        noValidate
        className="max-w-xl space-y-4 rounded-2xl glass p-6 "
        onSubmit={form.handleSubmit(async ({ currentPassword, newPassword }) => {
          try {
            await callApi(() => authApi.changePassword(currentPassword, newPassword));
            form.reset();
            toast.success(pick("পাসওয়ার্ড পরিবর্তন হয়েছে", "Password changed"), { description: pick("অন্য ডিভাইসের সেশনগুলো বন্ধ করা হয়েছে।", "Sessions on other devices have been signed out.") });
          } catch (error) {
            if (!applyFieldErrors(error, form.setError, ["currentPassword", "newPassword"])) form.setError("root", { message: errorMessage(error) });
          }
        })}
      >
        <FormField id="currentPassword" label={pick("বর্তমান পাসওয়ার্ড", "Current password")} required error={errors.currentPassword?.message}>
          <Input id="currentPassword" type="password" autoComplete="current-password" aria-invalid={Boolean(errors.currentPassword)} {...form.register("currentPassword")} />
        </FormField>
        <FormField id="newPassword" label={pick("নতুন পাসওয়ার্ড", "New password")} required error={errors.newPassword?.message} hint={pick("কমপক্ষে ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে", "At least 8 characters, mixing letters and numbers")}>
          <Input id="newPassword" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.newPassword)} {...form.register("newPassword")} />
        </FormField>
        <FormField id="confirmPassword" label={pick("নতুন পাসওয়ার্ড নিশ্চিত করুন", "Confirm new password")} required error={errors.confirmPassword?.message}>
          <Input id="confirmPassword" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} {...form.register("confirmPassword")} />
        </FormField>
        <FormError message={errors.root?.message} />
        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={form.formState.isSubmitting} className="bg-brand-600 text-white hover:bg-brand-700">
            {form.formState.isSubmitting ? pick("অপেক্ষা করুন…", "Please wait…") : pick("পাসওয়ার্ড পরিবর্তন করুন", "Change password")}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Production only: GET /auth/sessions, DELETE /auth/sessions/:id. */
export function SessionsList() {
  const { pick } = useLocale();
  const [sessions, setSessions] = useState<AccountSession[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [nonce, setNonce] = useState(0);
  const load = useCallback(async () => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    callApi(() => authApi.sessions())
      .then((list) => {
        if (cancelled) return;
        setSessions(list);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  return (
    <div className="space-y-6">
      <SectionHeading title={pick("সক্রিয় সেশন", "Active sessions")} subtitle={pick("যেসব ডিভাইসে আপনার অ্যাকাউন্টে লগইন করা আছে", "Devices where you are signed in to your account")} />
      {error ? <FormError message={error} /> : null}
      {!sessions && !error ? <LoadingSkeleton className="h-32" /> : null}
      {sessions ? (
        <ul className="max-w-xl space-y-3">
          {sessions.map((session) => (
            <SessionRow key={session.id} session={session} onRevoked={load} />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function SessionRow({ session, onRevoked }: { session: AccountSession; onRevoked: () => Promise<void> }) {
  const { locale, pick } = useLocale();
  const [busy, setBusy] = useState(false);
  const confirm = useConfirmClick(async () => {
    setBusy(true);
    try {
      await callApi(() => authApi.revokeSession(session.id));
      toast(pick("সেশনটি বন্ধ করা হয়েছে", "Session ended"));
      await onRevoked();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  });
  return (
    <li className="flex items-center gap-4 rounded-2xl glass p-4 ">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><MonitorSmartphone className="size-5" aria-hidden /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-ink-900">{session.userAgent ?? pick("অজানা ডিভাইস", "Unknown device")}</p>
        <p className="text-xs text-ink-500">
          {session.current ? pick("এই ডিভাইস · ", "This device · ") : ""}{pick("শেষ ব্যবহার ", "Last used ")}{dateText(session.lastUsedAt ?? session.createdAt, locale)}
        </p>
      </div>
      {session.current ? null : (
        <Button size="sm" variant="ghost" disabled={busy} onClick={confirm.onClick} className="text-danger hover:text-danger">
          {confirm.armed ? pick("নিশ্চিত? আবার চাপুন", "Confirm? Tap again") : pick("বন্ধ করুন", "End session")}
        </Button>
      )}
    </li>
  );
}
