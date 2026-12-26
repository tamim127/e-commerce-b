"use client";

import Link from "next/link";
import { Logo } from "@/components/layout/logo";
import { useLocale } from "@/lib/i18n/use-locale";

/** Shared frame for login, register and password pages. */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const { pick } = useLocale();
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-14">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-2xl glass p-7 sm:p-9">
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">{title}</h1>
          {subtitle ? <p className="mt-2 text-sm leading-relaxed text-ink-600">{subtitle}</p> : null}
          <div className="mt-7">{children}</div>
        </div>
        {footer ? <div className="mt-6 text-center text-sm text-ink-600">{footer}</div> : null}
        <p className="mt-5 text-center text-xs text-ink-500">
          <Link href="/" className="hover:text-brand-700">{pick("← হোমপেজে ফিরুন", "← Back to homepage")}</Link>
        </p>
      </div>
    </main>
  );
}
