import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/admin/admin-shell";
import { LocalizedText } from "@/components/admin/localized-text";
import { getAdminSession } from "@/lib/admin/session";
import { isStaff } from "@/lib/admin/permissions";

/**
 * Session gate for every admin page except /admin/login. Reading the session cookie is request-time data, so
 * (Cache Components) it sits behind <Suspense>; the fallback is a static skeleton of the shell.
 * This only decides what to render: the API re-checks the session and permissions on every request.
 */
export default function AdminPanelLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  const session = await getAdminSession();
  if (session.kind === "unauthenticated") redirect("/admin/login");
  if (session.kind === "unavailable")
    return (
      <GateMessage
        title={<LocalizedText bn="অ্যাডমিন প্যানেল এখন খোলা যাচ্ছে না" en="The admin panel cannot be opened right now" />}
        message={session.message}
      />
    );
  if (!isStaff(session.user)) {
    return (
      <GateMessage
        title={<LocalizedText bn="অনুমতি নেই" en="Access denied" />}
        message={
          <LocalizedText
            bn="এই অ্যাকাউন্ট দিয়ে অ্যাডমিন প্যানেলে প্রবেশের অনুমতি নেই। স্টাফ অ্যাকাউন্ট দিয়ে লগইন করুন।"
            en="This account does not have access to the admin panel. Log in with a staff account."
          />
        }
        action={
          <Link href="/admin/login" className="text-sm font-medium text-brand-700 underline underline-offset-4">
            <LocalizedText bn="অন্য অ্যাকাউন্টে লগইন" en="Log in with another account" />
          </Link>
        }
      />
    );
  }
  return <AdminShell user={session.user}>{children}</AdminShell>;
}

function GateMessage({ title, message, action }: { title: React.ReactNode; message: React.ReactNode; action?: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <div role="alert" className="max-w-md rounded-xl border border-border bg-white p-6 text-center shadow-card">
        <h1 className="text-lg font-semibold text-ink-900">{title}</h1>
        <p className="mt-2 text-sm text-ink-600">{message}</p>
        {action ? <div className="mt-4">{action}</div> : null}
      </div>
    </main>
  );
}

function ShellSkeleton() {
  return (
    <div className="flex min-h-dvh" aria-busy="true">
      <div className="hidden w-60 border-r border-border bg-white md:block" />
      <div className="flex flex-1 flex-col">
        <div className="h-14 border-b border-border bg-white" />
        <div role="status" className="p-6 text-sm text-ink-500">
          <LocalizedText bn="লোড হচ্ছে…" en="Loading…" />
        </div>
      </div>
    </div>
  );
}
