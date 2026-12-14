import Link from "next/link";
import { Logo } from "@/components/layout/logo";

/** Shared frame for login, register and password pages. */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center bg-linear-to-b from-brand-50 via-white to-white px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center">
          <Logo />
        </div>
        <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-float sm:p-8">
          <h1 className="text-2xl font-bold tracking-tight text-ink-900">{title}</h1>
          {subtitle ? <p className="mt-1.5 text-sm text-ink-600">{subtitle}</p> : null}
          <div className="mt-6">{children}</div>
        </div>
        {footer ? <div className="mt-6 text-center text-sm text-ink-600">{footer}</div> : null}
        <p className="mt-4 text-center text-xs text-ink-400">
          <Link href="/" className="hover:text-brand-700">← হোমপেজে ফিরুন</Link>
        </p>
      </div>
    </main>
  );
}
