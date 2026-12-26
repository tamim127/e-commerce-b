"use client";

import { LocaleToggle } from "@/components/layout/locale-toggle";
import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Boxes,
  ExternalLink,
  FileText,
  FolderTree,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Package,
  Settings,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Tags,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { apiFetch } from "@/lib/api/client";
import { visibleNav, type AdminIcon, type AdminUser } from "@/lib/admin/permissions";
import { cn } from "@/lib/utils";
import { AdminUserProvider } from "./admin-context";
import { useLocale } from "@/lib/i18n/use-locale";

/** English labels for the shared nav config (Bengali labels live in lib/admin/permissions). */
const NAV_EN: Record<string, string> = {
  "/admin": "Dashboard",
  "/admin/products": "Products",
  "/admin/categories": "Categories",
  "/admin/brands": "Brands",
  "/admin/inventory": "Inventory",
  "/admin/orders": "Orders",
  "/admin/customers": "Customers",
  "/admin/abandoned-carts": "Abandoned carts",
  "/admin/marketing": "Marketing",
  "/admin/content": "Content",
  "/admin/communication": "Communication",
  "/admin/settings": "Settings",
  "/admin/administration": "Administration",
};

const GROUP_EN: Record<string, string> = {
  সারসংক্ষেপ: "Overview",
  ক্যাটালগ: "Catalog",
  বিক্রয়: "Sales",
  স্টোর: "Store",
};

const ICONS: Record<AdminIcon, LucideIcon> = {
  overview: LayoutDashboard,
  products: Package,
  categories: FolderTree,
  brands: Tags,
  orders: ShoppingBag,
  customers: Users,
  carts: ShoppingCart,
  inventory: Boxes,
  marketing: Megaphone,
  content: FileText,
  settings: Settings,
  communication: Mail,
  administration: ShieldCheck,
};

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({ user, collapsed, onNavigate }: { user: AdminUser; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { pick } = useLocale();
  return (
    <nav aria-label={pick("অ্যাডমিন মেনু", "Admin menu")} className="flex flex-col gap-4">
      {visibleNav(user).map((group) => (
        <div key={group.label}>
          {collapsed ? null : <p className="mb-1 px-3 text-[11px] font-semibold tracking-wide text-ink-400 uppercase">{pick(group.label, GROUP_EN[group.label] ?? group.label)}</p>}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? pick(item.label, NAV_EN[item.href] ?? item.label) : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      active ? "bg-brand-50 text-brand-800" : "text-ink-700 hover:bg-ink-100 hover:text-ink-900",
                      collapsed && "justify-center px-2",
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span className={cn(collapsed && "sr-only")}>{pick(item.label, NAV_EN[item.href] ?? item.label)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function Brand({ collapsed }: { collapsed?: boolean }) {
  const { pick } = useLocale();
  return (
    <Link href="/admin" className="flex items-center gap-2 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <Image src="/brand/kroybela-logo.png" alt={pick("ক্রয়বেলা", "KroyBela")} width={collapsed ? 32 : 112} height={32} className="h-8 w-auto object-contain" priority />
      {collapsed ? null : <span className="rounded bg-ink-900 px-1.5 py-0.5 text-[10px] font-semibold text-white">{pick("অ্যাডমিন", "Admin")}</span>}
    </Link>
  );
}

export function AdminShell({ user, children }: { user: AdminUser; children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const router = useRouter();
  const { pick } = useLocale();

  async function logout() {
    setLoggingOut(true);
    try {
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // Even if the server call fails the cookie may already be gone; the login page re-checks the session.
    }
    router.replace("/admin/login");
    router.refresh();
  }

  return (
    <AdminUserProvider user={user}>
      <div className="flex min-h-dvh bg-ink-50">
        <a href="#admin-main" className="sr-only z-50 rounded bg-white px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          {pick("মূল অংশে যান", "Skip to content")}
        </a>

        {/* Desktop / tablet sidebar */}
        <aside
          className={cn(
            "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border bg-white transition-[width] duration-200 md:flex",
            collapsed ? "w-16" : "w-60",
          )}
        >
          <div className={cn("flex h-14 items-center border-b border-border px-3", collapsed ? "justify-center" : "justify-between")}>
            {collapsed ? null : <Brand />}
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={collapsed ? pick("মেনু বড় করুন", "Expand menu") : pick("মেনু ছোট করুন", "Collapse menu")}
              aria-expanded={!collapsed}
              className="rounded-lg p-1.5 text-ink-500 outline-none hover:bg-ink-100 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              {collapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2">
            <NavLinks user={user} collapsed={collapsed} />
          </div>
        </aside>

        {/* Mobile drawer */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-72 bg-white p-3">
            <SheetTitle className="sr-only">{pick("অ্যাডমিন মেনু", "Admin menu")}</SheetTitle>
            <div className="mb-3 px-1">
              <Brand />
            </div>
            <div className="overflow-y-auto">
              <NavLinks user={user} onNavigate={() => setMobileOpen(false)} />
            </div>
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-white/90 px-3 backdrop-blur sm:px-5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={pick("মেনু খুলুন", "Open menu")}
              className="rounded-lg p-2 text-ink-600 outline-none hover:bg-ink-100 focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden"
            >
              <Menu className="size-5" aria-hidden />
            </button>
            <div className="md:hidden">
              <Brand collapsed />
            </div>
            <div className="ml-auto flex items-center gap-2 sm:gap-3">
              <Link href="/" target="_blank" className="hidden items-center gap-1 text-sm text-ink-600 hover:text-ink-900 sm:inline-flex">
                {pick("স্টোর দেখুন", "View store")} <ExternalLink className="size-3.5" aria-hidden />
                <span className="sr-only">{pick("(নতুন ট্যাবে)", "(opens in a new tab)")}</span>
              </Link>
              <div className="hidden text-right sm:block">
                <p className="text-sm leading-tight font-medium text-ink-900">{user.fullName}</p>
                <p className="text-xs leading-tight text-ink-500">{user.roles.join(", ") || user.email}</p>
              </div>
              <LocaleToggle />
              <button
                type="button"
                onClick={logout}
                disabled={loggingOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-sm text-ink-700 outline-none hover:bg-ink-100 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
              >
                <LogOut className="size-4" aria-hidden />
                <span>{pick("লগআউট", "Log out")}</span>
              </button>
            </div>
          </header>
          <main id="admin-main" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-3 py-5 outline-none sm:px-5 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </AdminUserProvider>
  );
}
