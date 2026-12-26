/**
 * Admin navigation and client-side permission checks. The UI only hides what a user cannot use;
 * the API enforces every permission again (engineering/API_CONTRACTS.md, permission catalogue).
 */

export interface AdminUser {
  id: string;
  fullName: string;
  email: string;
  roles: string[];
  permissions: string[];
}

/** Same matching rules as the backend: "*" grants everything, "resource:*" grants every action on a resource. */
export function permissionMatches(granted: string, required: string): boolean {
  if (granted === "*" || granted === required) return true;
  if (granted.endsWith(":*")) return required.startsWith(granted.slice(0, -1));
  return false;
}

export function can(user: Pick<AdminUser, "permissions"> | null | undefined, ...required: string[]): boolean {
  if (!user) return false;
  return required.every((r) => user.permissions.some((g) => permissionMatches(g, r)));
}

export function canAny(user: Pick<AdminUser, "permissions"> | null | undefined, required: readonly string[]): boolean {
  return required.some((r) => can(user, r));
}

export type AdminIcon =
  | "overview"
  | "products"
  | "categories"
  | "brands"
  | "orders"
  | "customers"
  | "carts"
  | "inventory"
  | "marketing"
  | "content"
  | "homepage"
  | "settings"
  | "communication"
  | "administration";

export interface NavItem {
  href: string;
  label: string;
  icon: AdminIcon;
  /** Shown when the user has ANY of these. */
  anyOf: string[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const ADMIN_NAV: NavGroup[] = [
  {
    label: "সারসংক্ষেপ",
    items: [{ href: "/admin", label: "ড্যাশবোর্ড", icon: "overview", anyOf: ["dashboard:read"] }],
  },
  {
    label: "ক্যাটালগ",
    items: [
      { href: "/admin/products", label: "পণ্য", icon: "products", anyOf: ["products:read"] },
      { href: "/admin/categories", label: "ক্যাটাগরি", icon: "categories", anyOf: ["products:read"] },
      { href: "/admin/brands", label: "ব্র্যান্ড", icon: "brands", anyOf: ["products:read"] },
      { href: "/admin/inventory", label: "ইনভেন্টরি", icon: "inventory", anyOf: ["inventory:read"] },
    ],
  },
  {
    label: "বিক্রয়",
    items: [
      { href: "/admin/orders", label: "অর্ডার", icon: "orders", anyOf: ["orders:read"] },
      { href: "/admin/customers", label: "গ্রাহক", icon: "customers", anyOf: ["customers:read"] },
      { href: "/admin/abandoned-carts", label: "পরিত্যক্ত কার্ট", icon: "carts", anyOf: ["customers:read"] },
      { href: "/admin/marketing", label: "মার্কেটিং", icon: "marketing", anyOf: ["coupons:write", "campaigns:write"] },
    ],
  },
  {
    label: "স্টোর",
    items: [
      { href: "/admin/homepage", label: "হোমপেজ বিল্ডার", icon: "homepage", anyOf: ["content:write"] },
      { href: "/admin/content", label: "কনটেন্ট", icon: "content", anyOf: ["content:write"] },
      { href: "/admin/communication", label: "যোগাযোগ", icon: "communication", anyOf: ["communication:read", "reviews:moderate"] },
      { href: "/admin/settings", label: "সেটিংস", icon: "settings", anyOf: ["settings:write"] },
      { href: "/admin/administration", label: "প্রশাসন", icon: "administration", anyOf: ["roles:manage", "audit:read"] },
    ],
  },
];

/** Every permission that makes the admin panel useful; a user with none of them is not staff. */
export const STAFF_PERMISSIONS = Array.from(new Set(ADMIN_NAV.flatMap((g) => g.items.flatMap((i) => i.anyOf))));

export function isStaff(user: Pick<AdminUser, "permissions"> | null | undefined): boolean {
  return canAny(user, STAFF_PERMISSIONS);
}

export function visibleNav(user: Pick<AdminUser, "permissions"> | null | undefined): NavGroup[] {
  return ADMIN_NAV.map((g) => ({ ...g, items: g.items.filter((i) => canAny(user, i.anyOf)) })).filter((g) => g.items.length > 0);
}

/** First page the user may open (used after login when they lack dashboard:read). */
export function homeFor(user: Pick<AdminUser, "permissions"> | null | undefined): string {
  return visibleNav(user)[0]?.items[0]?.href ?? "/admin";
}

/** Only same-site admin paths are allowed as a post-login redirect target. */
export function safeAdminNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/admin") || next.startsWith("//") || next.startsWith("/admin/login")) return null;
  return next;
}
