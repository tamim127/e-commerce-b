"use client";

import { useState, type FormEvent } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api/client";
import { homeFor, isStaff, safeAdminNext, type AdminUser } from "@/lib/admin/permissions";
import { errorMessage, fieldErrorsOf } from "@/lib/admin/use-api";
import { InlineError, TextField } from "./ui";

export function AdminLoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    const local: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) local.email = "সঠিক ইমেইল ঠিকানা লিখুন।";
    if (!password) local.password = "পাসওয়ার্ড লিখুন।";
    setFieldErrors(local);
    setError(null);
    if (Object.keys(local).length) return;

    setPending(true);
    try {
      const user = await apiFetch<AdminUser>("/auth/login", { method: "POST", json: { email: email.trim(), password } });
      if (!isStaff({ permissions: user.permissions ?? [] })) {
        // Not staff: end the session again so a customer login does not linger from the admin page.
        await apiFetch("/auth/logout", { method: "POST" }).catch(() => undefined);
        setError("এই অ্যাকাউন্টে অ্যাডমিন প্যানেলের অনুমতি নেই।");
        return;
      }
      const next = safeAdminNext(search.get("next")) ?? homeFor({ permissions: user.permissions ?? [] });
      router.replace(next);
      router.refresh();
    } catch (err) {
      setFieldErrors(fieldErrorsOf(err));
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    // method="post": a submit before hydration must never put the credentials in the URL (history, logs).
    <form method="post" onSubmit={submit} noValidate className="w-full max-w-sm rounded-xl border border-border bg-white p-6 shadow-card" aria-labelledby="admin-login-title">
      <div className="mb-6 flex flex-col items-center gap-2 text-center">
        <Image src="/brand/kroybela-logo.png" alt="ক্রয়বেলা" width={140} height={40} className="h-10 w-auto object-contain" priority />
        <h1 id="admin-login-title" className="text-lg font-semibold text-ink-900">
          অ্যাডমিন লগইন
        </h1>
        <p className="text-sm text-ink-500">স্টাফ অ্যাকাউন্ট দিয়ে প্রবেশ করুন</p>
      </div>
      <div className="flex flex-col gap-4">
        <TextField
          label="ইমেইল"
          type="email"
          name="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
        />
        <TextField
          label="পাসওয়ার্ড"
          type="password"
          name="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
        />
        <InlineError message={error} />
        <Button type="submit" size="lg" className="w-full" disabled={pending} aria-busy={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          লগইন
        </Button>
      </div>
    </form>
  );
}
