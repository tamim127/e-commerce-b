"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, LogOut, MapPin, Package, Settings, Ticket, UserRound, LayoutDashboard, Heart } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { useAuthReady } from "@/hooks/use-auth-ready";
import { errorMessage } from "@/services/backend.service";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/stores/auth-store";
import { useLocale } from "@/lib/i18n/use-locale";

const NAV = [
  { href: "/account", label: { bn: "ড্যাশবোর্ড", en: "Dashboard" }, icon: LayoutDashboard },
  { href: "/account/orders", label: { bn: "আমার অর্ডার", en: "My orders" }, icon: Package },
  { href: "/account/profile", label: { bn: "প্রোফাইল", en: "Profile" }, icon: UserRound },
  { href: "/account/addresses", label: { bn: "ঠিকানা", en: "Addresses" }, icon: MapPin },
  { href: "/account/coupons", label: { bn: "কুপন", en: "Coupons" }, icon: Ticket },
  { href: "/account/stock-alerts", label: { bn: "স্টক অ্যালার্ট", en: "Stock alerts" }, icon: Bell },
  { href: "/wishlist", label: { bn: "উইশলিস্ট", en: "Wishlist" }, icon: Heart },
  { href: "/track-order", label: { bn: "অর্ডার ট্র্যাক", en: "Track order" }, icon: Settings },
];

/** Signed-in frame for every /account page. Shows a sign-in prompt for guests. */
export function AccountShell({ children }: { children: React.ReactNode }) {
  const { pick } = useLocale();
  const hydrated = useAuthReady();
  const user = useAuthStore((s) => s.user);
  const signOut = useAuthStore((s) => s.signOut);
  const pathname = usePathname();
  const router = useRouter();

  // Guests are sent to sign in; the prompt below stays on screen only until the redirect completes.
  useEffect(() => {
    if (hydrated && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [hydrated, user, pathname, router]);

  if (!hydrated) return <LoadingSkeleton className="h-96" />;

  if (!user) {
    return (
      // Exactly one h1 on the page (FS-006): the prompt's title is the page heading until the redirect completes.
      <EmptyState
        headingLevel={1}
        icon={UserRound}
        title={pick("অ্যাকাউন্টে প্রবেশ করুন", "Sign in to your account")}
        description={pick("অর্ডার, ঠিকানা ও প্রোফাইল দেখতে লগইন করুন।", "Sign in to see your orders, addresses and profile.")}
        action={
          <div className="flex gap-3">
            <Button render={<Link href={`/login?next=${encodeURIComponent(pathname)}`} />} className="bg-brand-600 text-white hover:bg-brand-700">{pick("লগইন", "Sign in")}</Button>
            <Button render={<Link href="/register" />} variant="outline">{pick("রেজিস্টার", "Register")}</Button>
          </div>
        }
      />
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
        <nav aria-label={pick("অ্যাকাউন্ট মেনু", "Account menu")}className="overflow-x-auto rounded-2xl glass p-2 ">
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
                    {pick(item.label.bn, item.label.en)}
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
              toast(pick("আপনি লগআউট করেছেন", "You have signed out"));
            } catch (error) {
              // The local session state is cleared either way; tell the user if the server call failed.
              toast.error(errorMessage(error));
            }
            router.push("/");
          }}
        >
          <LogOut className="size-4" aria-hidden /> {pick("লগআউট", "Sign out")}
        </Button>
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
