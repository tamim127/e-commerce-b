export interface NavLink {
  label: string;
  href: string;
}

/** Secondary links shown in the header nav row and the mobile menu. */
export const UTILITY_LINKS: NavLink[] = [
  { label: "নতুন পণ্য", href: "/category/fashion" },
  { label: "অফার", href: "/#flash-sale" },
  { label: "ব্র্যান্ড", href: "/#brands" },
  { label: "অর্ডার ট্র্যাক করুন", href: "/track-order" },
];

export const ACCOUNT_LINKS: NavLink[] = [
  { label: "আমার অ্যাকাউন্ট", href: "/account" },
  { label: "অর্ডার", href: "/account/orders" },
  { label: "ঠিকানা", href: "/account/addresses" },
  { label: "উইশলিস্ট", href: "/wishlist" },
];

export const FLASH_SALE_ENDS_AT = "2026-12-31T23:59:59+06:00";
