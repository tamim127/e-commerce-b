import type { Address, Order } from "@/types";

const home: Address = {
  id: "addr-demo-1",
  label: "বাসা",
  fullName: "রাফি আহমেদ",
  phone: "01712345678",
  division: "ঢাকা",
  district: "ঢাকা",
  upazila: "মিরপুর",
  addressLine: "বাড়ি ১২, রোড ৫, ব্লক সি, মিরপুর-১০",
  isDefault: true,
};

/** Demo orders so the account pages show realistic states on first visit. */
export const SEED_ORDERS: Order[] = [
  {
    id: "BP-261201-1001",
    orderNumber: "BP-261201-1001",
    customerId: "demo",
    items: [
      { productId: "gr-honey", variantId: null, name: "খাঁটি সুন্দরবন মধু", image: "/images/products/gr-honey.svg", unitPrice: 480, quantity: 2 },
      { productId: "bk-novel", variantId: null, name: "বাংলা উপন্যাস সংকলন", image: "/images/products/bk-novel.svg", unitPrice: 560, quantity: 1 },
    ],
    shippingAddress: home,
    paymentMethod: "cod",
    deliveryMethod: "standard",
    status: "delivered",
    subtotal: 1520,
    discount: 0,
    deliveryCharge: 0,
    total: 1520,
    createdAt: "2026-12-01T10:30:00+06:00",
    timeline: [
      { status: "pending", at: "2026-12-01T10:30:00+06:00", note: "অর্ডার গ্রহণ করা হয়েছে" },
      { status: "confirmed", at: "2026-12-01T12:00:00+06:00", note: "অর্ডার নিশ্চিত করা হয়েছে" },
      { status: "shipped", at: "2026-12-02T09:00:00+06:00", note: "পণ্য ডেলিভারির জন্য পাঠানো হয়েছে" },
      { status: "delivered", at: "2026-12-03T15:20:00+06:00", note: "পণ্য গ্রাহককে বুঝিয়ে দেওয়া হয়েছে" },
    ],
  },
  {
    id: "BP-261210-2044",
    orderNumber: "BP-261210-2044",
    customerId: "demo",
    items: [
      { productId: "el-powerbank", variantId: null, name: "১০০০০ mAh পাওয়ার ব্যাংক", image: "/images/products/el-powerbank.svg", unitPrice: 1690, quantity: 1 },
      { productId: "sp-water-bottle", variantId: "sp-water-bottle-v2", name: "স্টেইনলেস স্টিল ওয়াটার বোতল", image: "/images/products/sp-water-bottle.svg", unitPrice: 760, quantity: 1, variantLabel: "রং: নীল" },
    ],
    shippingAddress: home,
    paymentMethod: "bkash",
    deliveryMethod: "express",
    status: "shipped",
    subtotal: 2450,
    discount: 0,
    deliveryCharge: 150,
    total: 2600,
    createdAt: "2026-12-10T18:05:00+06:00",
    timeline: [
      { status: "pending", at: "2026-12-10T18:05:00+06:00", note: "অর্ডার গ্রহণ করা হয়েছে" },
      { status: "confirmed", at: "2026-12-11T09:40:00+06:00", note: "বিকাশ পেমেন্ট যাচাই করা হয়েছে" },
      { status: "shipped", at: "2026-12-12T11:15:00+06:00", note: "কুরিয়ারে হস্তান্তর করা হয়েছে" },
    ],
  },
];
