"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Boxes,
  ChevronDown,
  ExternalLink,
  FileText,
  FolderTree,
  Inbox,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Mail,
  Menu,
  Megaphone,
  PanelLeftClose,
  PanelLeftOpen,
  Package,
  PackagePlus,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  ShoppingBag,
  ShoppingCart,
  Star,
  Tags,
  TriangleAlert,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { LocaleToggle } from "@/components/layout/locale-toggle";
import { localCount } from "@/components/shared/locale-digits";
import { apiFetch } from "@/lib/api/client";
import { can, visibleNav, type AdminIcon, type AdminUser } from "@/lib/admin/permissions";
import { useApiQuery } from "@/lib/admin/use-api";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n/use-locale";
import { AdminUserProvider } from "./admin-context";
import { CommandPalette, type PaletteItem } from "./command-palette";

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
  "/admin/homepage": "Homepage builder",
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

const ROLE_LABEL: Record<string, { bn: string; en: string }> = {
  admin: { bn: "অ্যাডমিন", en: "Admin" },
  catalog_manager: { bn: "ক্যাটালগ ম্যানেজার", en: "Catalog manager" },
  order_manager: { bn: "অর্ডার ম্যানেজার", en: "Order manager" },
  support: { bn: "সাপোর্ট", en: "Support" },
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
  homepage: LayoutTemplate,
  settings: Settings,
  communication: Mail,
  administration: ShieldCheck,
};

interface InboxCounts {
  orders: { open: number; pendingPayment: number };
  products: { lowStock: number };
  inbox: { newContactMessages: number; pendingReviews: number; paymentProofs?: number };
}

function isActive(pathname: string, href: string) {
  return href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(`${href}/`);
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "A";
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-xs font-bold text-white ring-2 ring-white/20", className)}
    >
      {initials(name)}
    </span>
  );
}

function NavLinks({ user, collapsed, onNavigate }: { user: AdminUser; collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { pick } = useLocale();
  return (
    <nav aria-label={pick("অ্যাডমিন মেনু", "Admin menu")} className="flex flex-col gap-5">
      {visibleNav(user).map((group) => (
        <div key={group.label}>
          {collapsed ? (
            <div className="mx-auto mb-2 h-px w-6 bg-white/10" aria-hidden />
          ) : (
            <p className="mb-1.5 px-3 text-[10.5px] font-semibold tracking-[0.12em] text-white/40 uppercase">{pick(group.label, GROUP_EN[group.label] ?? group.label)}</p>
          )}
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(pathname, item.href);
              const label = pick(item.label, NAV_EN[item.href] ?? item.label);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? label : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-brand-300",
                      active
                        ? "bg-white/[0.09] text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.06)]"
                        : "text-white/65 hover:bg-white/[0.05] hover:text-white",
                      collapsed && "justify-center px-2",
                    )}
                  >
                    {active ? <span className="absolute top-1/2 left-0 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-300" aria-hidden /> : null}
                    <Icon className={cn("size-[18px] shrink-0 transition-colors", active ? "text-brand-300" : "text-white/50 group-hover:text-white/80")} aria-hidden />
                    <span className={cn("truncate", collapsed && "sr-only")}>{label}</span>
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
    <Link href="/admin" className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white shadow-sm">
        <Image src="/brand/kroybela-logo.png" alt={pick("ক্রয়বেলা", "KroyBela")} width={28} height={28} className="h-6 w-auto object-contain" priority />
      </span>
      {collapsed ? null : (
        <span className="min-w-0 leading-tight">
          <span className="block text-sm font-bold text-white">{pick("ক্রয়বেলা", "KroyBela")}</span>
          <span className="block text-[11px] font-medium text-white/50">{pick("স্টোর কন্ট্রোল প্যানেল", "Store control panel")}</span>
        </span>
      )}
    </Link>
  );
}

function SidebarSurface({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative flex h-full flex-col overflow-hidden bg-[#0b221b] text-white", className)}>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_60%_at_0%_0%,rgb(26_155_111/0.28),transparent_60%),radial-gradient(90%_50%_at_100%_100%,rgb(232_101_28/0.10),transparent_60%)]"
      />
      <div className="relative flex h-full flex-col">{children}</div>
    </div>
  );
}

function UserCard({ user, collapsed }: { user: AdminUser; collapsed?: boolean }) {
  const { pick } = useLocale();
  const role = user.roles[0];
  const roleLabel = role ? (ROLE_LABEL[role] ? pick(ROLE_LABEL[role].bn, ROLE_LABEL[role].en) : role) : user.email;
  return (
    <div className={cn("flex items-center gap-3 rounded-2xl bg-white/[0.06] p-2.5 ring-1 ring-white/[0.06]", collapsed && "justify-center bg-transparent p-0 ring-0")}>
      <Avatar name={user.fullName} />
      {collapsed ? null : (
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">{user.fullName}</p>
          <p className="truncate text-xs text-white/50">{roleLabel}</p>
        </div>
      )}
    </div>
  );
}

/** Bell with what needs attention (orders, payments, stock, messages, reviews); only for users who can read the dashboard. */
function Notifications({ user }: { user: AdminUser }) {
  const { pick, locale } = useLocale();
  const allowed = can(user, "dashboard:read");
  const { data } = useApiQuery<InboxCounts>(allowed ? "/admin/dashboard/overview" : null);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  if (!allowed) return null;
  const items = data
    ? [
        { n: data.inbox.paymentProofs ?? 0, icon: Smartphone, href: "/admin/orders?proof=SUBMITTED", label: pick("যাচাইয়ের অপেক্ষায় TrxID", "TrxIDs waiting to be verified"), tone: "text-violet-700 bg-violet-50" },
        { n: data.orders.pendingPayment, icon: Wallet, href: "/admin/orders?status=PENDING_PAYMENT", label: pick("পেমেন্টের অপেক্ষায় অর্ডার", "Orders awaiting payment"), tone: "text-amber-700 bg-amber-50" },
        { n: data.orders.open, icon: ShoppingBag, href: "/admin/orders", label: pick("প্রক্রিয়াধীন অর্ডার", "Open orders to handle"), tone: "text-brand-700 bg-brand-50" },
        { n: data.products.lowStock, icon: TriangleAlert, href: "/admin/inventory", label: pick("কম স্টকের পণ্য", "Low-stock items"), tone: "text-rose-700 bg-rose-50" },
        { n: data.inbox.newContactMessages, icon: Inbox, href: "/admin/communication", label: pick("নতুন বার্তা", "New messages"), tone: "text-sky-700 bg-sky-50" },
        { n: data.inbox.pendingReviews, icon: Star, href: "/admin/communication?tab=reviews", label: pick("অনুমোদনের অপেক্ষায় রিভিউ", "Reviews awaiting approval"), tone: "text-violet-700 bg-violet-50" },
      ].filter((i) => i.n > 0)
    : [];
  const total = items.reduce((s, i) => s + i.n, 0);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={pick(`নোটিফিকেশন (${total})`, `Notifications (${total})`)}
        className="relative grid size-10 place-items-center rounded-xl text-ink-600 outline-none transition hover:bg-ink-100 hover:text-ink-900 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Bell className="size-[18px]" aria-hidden />
        {total > 0 ? (
          <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-promo-600 px-1 text-[10px] leading-4 font-bold text-white ring-2 ring-white">
            {total > 99 ? `${localCount(99, locale)}+` : localCount(total, locale)}
          </span>
        ) : null}
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-float animate-fade-up">
          <p className="border-b border-ink-100 px-4 py-3 text-sm font-semibold text-ink-900">{pick("যা দেখা দরকার", "Needs your attention")}</p>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-ink-500">{pick("সব ঠিক আছে, কিছু বাকি নেই 🎉", "All clear, nothing waiting 🎉")}</p>
          ) : (
            <ul className="p-1.5">
              {items.map((i) => (
                <li key={i.href}>
                  <Link href={i.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl px-2.5 py-2 text-sm text-ink-800 hover:bg-ink-50">
                    <span className={cn("grid size-8 place-items-center rounded-lg", i.tone)}>
                      <i.icon className="size-4" aria-hidden />
                    </span>
                    <span className="flex-1">{i.label}</span>
                    <span className="font-semibold tabular-nums text-ink-900">{localCount(i.n, locale)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}

function AccountMenu({ user, onLogout, loggingOut }: { user: AdminUser; onLogout: () => void; loggingOut: boolean }) {
  const { pick } = useLocale();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={pick("অ্যাকাউন্ট মেনু", "Account menu")}
        className="flex items-center gap-2 rounded-xl py-1 pr-2 pl-1 outline-none transition hover:bg-ink-100 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <Avatar name={user.fullName} className="size-8 ring-0" />
        <span className="hidden max-w-28 truncate text-sm font-medium text-ink-800 lg:block">{user.fullName}</span>
        <ChevronDown className="hidden size-4 text-ink-400 lg:block" aria-hidden />
      </button>
      {open ? (
        <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-ink-100 bg-white p-1.5 shadow-float animate-fade-up">
          <div className="px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-ink-900">{user.fullName}</p>
            <p className="truncate text-xs text-ink-500">{user.email}</p>
          </div>
          <div className="my-1 h-px bg-ink-100" />
          <Link href="/" target="_blank" className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50">
            <ExternalLink className="size-4 text-ink-400" aria-hidden /> {pick("স্টোর দেখুন", "View store")}
            <span className="sr-only">{pick("(নতুন ট্যাবে)", "(opens in a new tab)")}</span>
          </Link>
          {can(user, "settings:write") ? (
            <Link href="/admin/settings" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-ink-700 hover:bg-ink-50">
              <Settings className="size-4 text-ink-400" aria-hidden /> {pick("সেটিংস", "Settings")}
            </Link>
          ) : null}
          <button
            type="button"
            onClick={onLogout}
            disabled={loggingOut}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50 disabled:opacity-60"
          >
            <LogOut className="size-4" aria-hidden /> {pick("লগআউট", "Log out")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function AdminShell({ user, children }: { user: AdminUser; children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const { pick } = useLocale();

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const groups = visibleNav(user);
  const current = groups.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label }))).find((i) => isActive(pathname, i.href));

  const paletteItems = useMemo<PaletteItem[]>(() => {
    const pages = visibleNav(user).flatMap((g) =>
      g.items.map((i) => ({
        id: i.href,
        label: pick(i.label, NAV_EN[i.href] ?? i.label),
        group: pick("পেজ", "Pages"),
        href: i.href,
        icon: ICONS[i.icon],
        keywords: `${i.label} ${NAV_EN[i.href] ?? ""}`,
      })),
    );
    const actions: PaletteItem[] = [];
    if (can(user, "products:write")) actions.push({ id: "new-product", label: pick("নতুন পণ্য যোগ করুন", "Add a new product"), group: pick("দ্রুত কাজ", "Quick actions"), href: "/admin/products/new", icon: PackagePlus, keywords: "new product add নতুন পণ্য" });
    if (can(user, "orders:read")) actions.push({ id: "pending-orders", label: pick("পেমেন্টের অপেক্ষায় অর্ডার", "Orders awaiting payment"), group: pick("দ্রুত কাজ", "Quick actions"), href: "/admin/orders?status=PENDING_PAYMENT", icon: Wallet, keywords: "pending payment" });
    if (can(user, "content:write")) actions.push({ id: "banners", label: pick("ব্যানার ও কনটেন্ট সম্পাদনা", "Edit banners and content"), group: pick("দ্রুত কাজ", "Quick actions"), href: "/admin/content", icon: FileText, keywords: "banner hero ব্যানার" });
    return [...actions, ...pages];
  }, [user, pick]);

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
      <div className="flex min-h-dvh bg-[#f4f5f2]">
        <a href="#admin-main" className="sr-only z-50 rounded bg-white px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
          {pick("মূল অংশে যান", "Skip to content")}
        </a>

        {/* Desktop / tablet sidebar */}
        <aside className={cn("sticky top-0 hidden h-dvh shrink-0 transition-[width] duration-200 md:block", collapsed ? "w-[76px]" : "w-[264px]")}>
          <SidebarSurface>
            <div className={cn("flex h-16 items-center px-4", collapsed ? "justify-center px-2" : "justify-between")}>
              {collapsed ? <Brand collapsed /> : <Brand />}
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-3 [scrollbar-width:thin]">
              <NavLinks user={user} collapsed={collapsed} />
            </div>
            <div className="space-y-2 p-3">
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? pick("মেনু বড় করুন", "Expand menu") : pick("মেনু ছোট করুন", "Collapse menu")}
                aria-expanded={!collapsed}
                className={cn(
                  "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-white/50 outline-none transition hover:bg-white/[0.05] hover:text-white focus-visible:ring-2 focus-visible:ring-brand-300",
                  collapsed && "justify-center px-2",
                )}
              >
                {collapsed ? <PanelLeftOpen className="size-4" aria-hidden /> : <PanelLeftClose className="size-4" aria-hidden />}
                {collapsed ? null : pick("মেনু ছোট করুন", "Collapse")}
              </button>
              <UserCard user={user} collapsed={collapsed} />
            </div>
          </SidebarSurface>
        </aside>

        {/* Mobile drawer */}
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" className="w-72 border-0 p-0">
            <SheetTitle className="sr-only">{pick("অ্যাডমিন মেনু", "Admin menu")}</SheetTitle>
            <SidebarSurface>
              <div className="flex h-16 items-center px-4">
                <Brand />
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-3">
                <NavLinks user={user} onNavigate={() => setMobileOpen(false)} />
              </div>
              <div className="p-3">
                <UserCard user={user} />
              </div>
            </SidebarSurface>
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-ink-200/60 bg-[#f4f5f2]/80 px-3 backdrop-blur-xl sm:gap-3 sm:px-6">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label={pick("মেনু খুলুন", "Open menu")}
              className="grid size-10 place-items-center rounded-xl text-ink-600 outline-none hover:bg-ink-100 focus-visible:ring-3 focus-visible:ring-ring/50 md:hidden"
            >
              <Menu className="size-5" aria-hidden />
            </button>
            <div className="hidden min-w-0 sm:block">
              <p className="text-[11px] font-medium tracking-wide text-ink-400 uppercase">
                {current ? pick(current.group, GROUP_EN[current.group] ?? current.group) : pick("অ্যাডমিন", "Admin")}
              </p>
              <p className="truncate text-sm font-semibold text-ink-900">{current ? pick(current.label, NAV_EN[current.href] ?? current.label) : ""}</p>
            </div>

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="mx-auto flex h-10 w-full max-w-md items-center gap-2.5 rounded-xl border border-ink-200/80 bg-white px-3 text-sm text-ink-400 shadow-card outline-none transition hover:border-ink-300 focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <Search className="size-4" aria-hidden />
              <span className="flex-1 truncate text-left">{pick("খুঁজুন বা দ্রুত যান…", "Search or jump to…")}</span>
              <kbd className="hidden rounded-md border border-ink-200 bg-ink-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-ink-500 sm:block">Ctrl K</kbd>
            </button>

            <div className="flex items-center gap-1 sm:gap-2">
              <LocaleToggle />
              <Notifications user={user} />
              <AccountMenu user={user} onLogout={logout} loggingOut={loggingOut} />
            </div>
          </header>
          <main id="admin-main" tabIndex={-1} className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-6 outline-none sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} items={paletteItems} />
    </AdminUserProvider>
  );
}
