"use client";

import { useCallback, useEffect, useState } from "react";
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
import { formatDateBn } from "@/lib/date";
import { applyFieldErrors } from "@/lib/api/form-errors";
import type { AccountSession } from "@/lib/api/mappers";
import { authApi } from "@/lib/api/storefront";
import { callApi, errorMessage } from "@/services/backend.service";

const schema = z
  .object({ currentPassword: z.string().min(1, "বর্তমান পাসওয়ার্ড লিখুন"), newPassword: newPasswordSchema, confirmPassword: z.string() })
  .refine((v) => v.newPassword === v.confirmPassword, { path: ["confirmPassword"], message: "দুটি পাসওয়ার্ড মিলছে না" })
  .refine((v) => v.newPassword !== v.currentPassword, { path: ["newPassword"], message: "নতুন পাসওয়ার্ড বর্তমানটির থেকে আলাদা হতে হবে" });
type PasswordValues = z.infer<typeof schema>;

/** Production only: POST /auth/change-password. */
export function ChangePasswordForm() {
  const form = useForm<PasswordValues>({ resolver: zodResolver(schema), defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" } });
  const errors = form.formState.errors;
  return (
    <div className="space-y-6">
      <SectionHeading title="পাসওয়ার্ড পরিবর্তন" subtitle="নিয়মিত পাসওয়ার্ড পরিবর্তন আপনার অ্যাকাউন্ট নিরাপদ রাখে" />
      <form method="post"
        noValidate
        className="max-w-xl space-y-4 rounded-2xl glass p-6 "
        onSubmit={form.handleSubmit(async ({ currentPassword, newPassword }) => {
          try {
            await callApi(() => authApi.changePassword(currentPassword, newPassword));
            form.reset();
            toast.success("পাসওয়ার্ড পরিবর্তন হয়েছে", { description: "অন্য ডিভাইসের সেশনগুলো বন্ধ করা হয়েছে।" });
          } catch (error) {
            if (!applyFieldErrors(error, form.setError, ["currentPassword", "newPassword"])) form.setError("root", { message: errorMessage(error) });
          }
        })}
      >
        <FormField id="currentPassword" label="বর্তমান পাসওয়ার্ড" required error={errors.currentPassword?.message}>
          <Input id="currentPassword" type="password" autoComplete="current-password" aria-invalid={Boolean(errors.currentPassword)} {...form.register("currentPassword")} />
        </FormField>
        <FormField id="newPassword" label="নতুন পাসওয়ার্ড" required error={errors.newPassword?.message} hint="কমপক্ষে ৮ অক্ষর, অক্ষর ও সংখ্যা মিলিয়ে">
          <Input id="newPassword" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.newPassword)} {...form.register("newPassword")} />
        </FormField>
        <FormField id="confirmPassword" label="নতুন পাসওয়ার্ড নিশ্চিত করুন" required error={errors.confirmPassword?.message}>
          <Input id="confirmPassword" type="password" autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} {...form.register("confirmPassword")} />
        </FormField>
        <FormError message={errors.root?.message} />
        <div className="flex justify-end pt-2">
          <Button type="submit" disabled={form.formState.isSubmitting} className="bg-brand-600 text-white hover:bg-brand-700">
            {form.formState.isSubmitting ? "অপেক্ষা করুন…" : "পাসওয়ার্ড পরিবর্তন করুন"}
          </Button>
        </div>
      </form>
    </div>
  );
}

/** Production only: GET /auth/sessions, DELETE /auth/sessions/:id. */
export function SessionsList() {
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
      <SectionHeading title="সক্রিয় সেশন" subtitle="যেসব ডিভাইসে আপনার অ্যাকাউন্টে লগইন করা আছে" />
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
  const [busy, setBusy] = useState(false);
  const confirm = useConfirmClick(async () => {
    setBusy(true);
    try {
      await callApi(() => authApi.revokeSession(session.id));
      toast("সেশনটি বন্ধ করা হয়েছে");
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
        <p className="truncate text-sm font-semibold text-ink-900">{session.userAgent ?? "অজানা ডিভাইস"}</p>
        <p className="text-xs text-ink-500">
          {session.current ? "এই ডিভাইস · " : ""}শেষ ব্যবহার {formatDateBn(session.lastUsedAt ?? session.createdAt)}
        </p>
      </div>
      {session.current ? null : (
        <Button size="sm" variant="ghost" disabled={busy} onClick={confirm.onClick} className="text-danger hover:text-danger">
          {confirm.armed ? "নিশ্চিত? আবার চাপুন" : "বন্ধ করুন"}
        </Button>
      )}
    </li>
  );
}
