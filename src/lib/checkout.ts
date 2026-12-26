import { z } from "@/lib/zod";
import { SITE_CONFIG } from "@/config/site";
import { toBengaliDigits } from "@/lib/format";
import { computeTotals, STANDARD_DELIVERY_CHARGE, type ResolvedLine } from "@/lib/cart";
import type { DeliveryMethod, Order, OrderItem, PaymentMethod } from "@/types";

/** Bangladeshi mobile numbers: 11 digits starting 013–019. */
export const BD_PHONE = /^01[3-9]\d{8}$/;

/** Accepts Bengali digits, spaces/hyphens and the +880/880 prefix and returns the local 01XXXXXXXXX form. */
export function normalizePhone(raw: string): string {
  const digits = "০১২৩৪৫৬৭৮৯";
  const s = raw.replace(/[০-৯]/g, (d) => String(digits.indexOf(d))).replace(/[\s\-().]/g, "");
  if (s.startsWith("+880")) return "0" + s.slice(4);
  if (s.startsWith("880")) return "0" + s.slice(3);
  return s;
}

/** Required Bangladeshi mobile number; normalised before the pattern check. */
export const bdPhone = (message: string) => z.string().trim().transform(normalizePhone).pipe(z.string().regex(BD_PHONE, message));

/** Address form schema; validation messages follow the language switch. */
export function buildAddressSchema(locale: "bn" | "en") {
  const p = (bn: string, en: string) => (locale === "en" ? en : bn);
  return z.object({
    fullName: z.string().trim().min(2, p("পূর্ণ নাম লিখুন", "Enter your full name")).max(80, p("নামটি অনেক লম্বা", "Name is too long")),
    phone: bdPhone(p("সঠিক মোবাইল নম্বর লিখুন (01XXXXXXXXX)", "Enter a valid mobile number (01XXXXXXXXX)")),
    division: z.string().min(1, p("বিভাগ বেছে নিন", "Choose a division")),
    district: z.string().min(1, p("জেলা বেছে নিন", "Choose a district")),
    upazila: z.string().min(1, p("উপজেলা/থানা বেছে নিন", "Choose an upazila/thana")),
    addressLine: z
      .string()
      .trim()
      .min(10, p("সম্পূর্ণ ঠিকানা লিখুন (এলাকা, রাস্তা, বাড়ি নম্বর)", "Enter the full address (area, road, house number)"))
      .max(200, p("ঠিকানাটি অনেক লম্বা", "Address is too long")),
  });
}

export const addressSchema = buildAddressSchema("bn");

export type AddressFormValues = z.infer<typeof addressSchema>;

export const checkoutSchema = addressSchema
  .extend({
    email: z.email("সঠিক ইমেইল ঠিকানা লিখুন"),
    deliveryMethod: z.enum(["standard", "express", "pickup"]),
    paymentMethod: z.enum(["cod", "bkash", "nagad", "card"]),
    walletNumber: z.string().trim(),
    cardLast4: z.string().trim(),
    cardholderName: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    if (values.paymentMethod === "bkash" || values.paymentMethod === "nagad") {
      if (!BD_PHONE.test(normalizePhone(values.walletNumber))) {
        ctx.addIssue({ code: "custom", path: ["walletNumber"], message: "সিমুলেশনের জন্য ওয়ালেট নম্বর লিখুন" });
      }
    }
    if (values.paymentMethod === "card") {
      if (!/^\d{4}$/.test(values.cardLast4)) {
        ctx.addIssue({ code: "custom", path: ["cardLast4"], message: "কার্ডের শেষ ৪ সংখ্যা লিখুন" });
      }
      if (values.cardholderName.length < 2) {
        ctx.addIssue({ code: "custom", path: ["cardholderName"], message: "কার্ডধারীর নাম লিখুন" });
      }
    }
  });

export type CheckoutValues = z.infer<typeof checkoutSchema>;

export const DELIVERY_OPTIONS: Array<{ value: DeliveryMethod; label: string; description: string }> = [
  { value: "standard", label: "স্ট্যান্ডার্ড ডেলিভারি", description: "২–৫ কার্যদিবস · ১৫০০ টাকার উপরে ফ্রি" },
  { value: "express", label: "এক্সপ্রেস ডেলিভারি", description: "ঢাকায় ২৪ ঘণ্টা, অন্যত্র ১–২ দিন · ৳১৫০" },
  { value: "pickup", label: "স্টোর পিকআপ", description: `${SITE_CONFIG.pickupStoreName || "স্টোর"} থেকে সংগ্রহ · বিনামূল্যে` },
];

export const PAYMENT_OPTIONS: Array<{ value: PaymentMethod; label: string; description: string }> = [
  { value: "cod", label: "ক্যাশ অন ডেলিভারি", description: "পণ্য হাতে পেয়ে টাকা পরিশোধ করুন" },
  { value: "bkash", label: "bKash", description: "সিমুলেশন — কোনো প্রকৃত লেনদেন হয় না" },
  { value: "nagad", label: "Nagad", description: "সিমুলেশন — কোনো প্রকৃত লেনদেন হয় না" },
  { value: "card", label: "ডেবিট / ক্রেডিট কার্ড", description: "সিমুলেশন — কার্ডের তথ্য সংরক্ষিত হয় না" },
];

/** Standard delivery copy; the free-delivery amount is the owner setting, not a fixed text. */
export function standardDeliveryDescription(threshold: number | null): string {
  return threshold === null ? "২–৫ কার্যদিবস" : `২–৫ কার্যদিবস · ${toBengaliDigits(threshold)} টাকার উপরে ফ্রি`;
}

export function shippingCost(method: DeliveryMethod, subtotal: number, freeDeliveryThreshold: number | null): number {
  if (method === "pickup") return 0;
  if (method === "express") return 150;
  return subtotal === 0 || (freeDeliveryThreshold !== null && subtotal >= freeDeliveryThreshold) ? 0 : STANDARD_DELIVERY_CHARGE;
}

export interface CheckoutTotals {
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  couponCode?: string;
  couponError?: string;
}

/** Totals for the chosen delivery method. A delivery coupon waives shipping for any method. */
export function checkoutTotals(
  lines: ResolvedLine[],
  couponCode: string | null,
  method: DeliveryMethod,
  now: Date,
  freeDeliveryThreshold: number | null,
): CheckoutTotals {
  const base = computeTotals(lines, couponCode, now, freeDeliveryThreshold);
  const waived = base.appliedCoupon?.type === "delivery";
  const shipping = waived ? 0 : shippingCost(method, base.subtotal, freeDeliveryThreshold);
  return {
    subtotal: base.subtotal,
    discount: base.discount,
    shipping,
    total: base.subtotal - base.discount + shipping,
    couponCode: base.appliedCoupon?.code,
    couponError: base.couponError,
  };
}

function orderNumber(now: Date): string {
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const rand = String(Math.floor(1000 + Math.random() * 9000));
  return `BP-${yy}${mm}${dd}-${rand}`;
}

/** Turn checkout input and cart lines into a stored order. */
export function buildOrder(
  lines: ResolvedLine[],
  values: CheckoutValues,
  totals: CheckoutTotals,
  customerId: string,
  now: Date,
): Order {
  const items: OrderItem[] = lines
    .filter((line) => line.quantity > 0)
    .map((line) => ({
      productId: line.product.id,
      variantId: line.variant?.id ?? null,
      name: line.product.name,
      image: line.product.images[0],
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      variantLabel: line.optionLabel || undefined,
    }));
  const number = orderNumber(now);
  const at = now.toISOString();

  return {
    id: number,
    orderNumber: number,
    customerId,
    items,
    shippingAddress: {
      id: `addr-${number}`,
      label: "ডেলিভারি",
      fullName: values.fullName,
      phone: values.phone,
      division: values.division,
      district: values.district,
      upazila: values.upazila,
      addressLine: values.addressLine,
      isDefault: false,
    },
    paymentMethod: values.paymentMethod,
    deliveryMethod: values.deliveryMethod,
    status: "pending",
    subtotal: totals.subtotal,
    discount: totals.discount,
    deliveryCharge: totals.shipping,
    total: totals.total,
    couponCode: totals.couponCode,
    createdAt: at,
    timeline: [{ status: "pending", at, note: "অর্ডার গ্রহণ করা হয়েছে" }],
  };
}
