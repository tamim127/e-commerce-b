"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, MapPin, Package, Settings, UserRound, LayoutDashboard, Heart } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { errorMessage } from "@/services/backend.service";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";

const NAV = [
  { href: "/account", label: "ড্যাশবোর্ড", icon: LayoutDashboard },
  { href: "/account/orders", label: "আমার অর্ডার", icon: Package },
  { href: "/account/profile", label: "প্রোফাইল", icon: UserRound },
  { href: "/account/addresses", label: "ঠিকানা", icon: MapPin },
  { href: "/wishlist", label: "উইশলিস্ট", icon: Heart },
  { href: "/track-order", label: "অর্ডার ট্র্যাক", icon: Settings },
];

/** Signed-in frame for every /account page. Shows a sign-in prompt for guests. */
export function AccountShell({ children }: { children: React.ReactNode }) {
  const hydrated = useAuthReady();
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const pathname = usePathname();
  const router = useRouter();

  if (!hydrated) return <LoadingSkeleton className="h-96" />;

  if (!user) {
    return (
      <>
      <h1 className="sr-only">আমার অ্যাকাউন্ট</h1>
      <EmptyState
        icon={UserRound}
        title="অ্যাকাউন্টে প্রবেশ করুন"
        description="অর্ডার, ঠিকানা ও প্রোফাইল দেখতে লগইন করুন।"
        action={
          <div className="flex gap-3">
            <Button render={<Link href={`/login?next=${encodeURIComponent(pathname)}`} />} className="bg-brand-600 text-white hover:bg-brand-700">লগইন</Button>
            <Button render={<Link href="/register" />} variant="outline">রেজিস্টার</Button>
          </div>
        }
      />
      </>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="space-y-4">
        <div className="flex items-center gap-3 rounded-2xl glass p-4 ">
          <span className="flex size-11 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-800">
            {user.fullName.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink-900">{user.fullName}</p>
            <p className="truncate text-xs text-ink-500">{user.email}</p>
          </div>
        </div>
        <nav aria-label="অ্যাকাউন্ট মেনু" className="overflow-x-auto rounded-2xl glass p-2 ">
          <ul className="flex gap-1 lg:flex-col">
            {NAV.map((item) => {
              const active = item.href === "/account" ? pathname === "/account" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium whitespace-nowrap transition",
                      active ? "bg-brand-50 text-brand-800" : "text-ink-700 hover:bg-ink-50",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Button
          variant="outline"
          className="w-full justify-start gap-2"
          onClick={async () => {
            try {
              await signOut();
              toast("আপনি লগআউট করেছেন");
            } catch (error) {
              // The local session state is cleared either way; tell the user if the server call failed.
              toast.error(errorMessage(error));
            }
            router.push("/");
          }}
        >
          <LogOut className="size-4" aria-hidden /> লগআউট
        </Button>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
