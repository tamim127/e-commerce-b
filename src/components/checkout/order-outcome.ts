import type { OrderStatus, PaymentStatus } from "@/types";

export type OutcomeTone = "success" | "waiting" | "problem";

export interface OrderOutcome {
  tone: OutcomeTone;
  heading: string;
  summary: string;
  /** Offer "pay again": the API allows a new POST /payments/initiate while the order still awaits payment. */
  canRetryPayment: boolean;
}

/**
 * Heading and summary of the checkout result page, decided ONLY from the server's order and payment status
 * (never from the provider's return URL). `payment` undefined = not read yet.
 */
export function orderOutcome(input: { paymentMethod: string; orderStatus: OrderStatus; payment?: PaymentStatus; demo?: boolean }): OrderOutcome {
  const { paymentMethod, orderStatus, payment, demo } = input;
  if (orderStatus === "cancelled") {
    return { tone: "problem", heading: "অর্ডারটি বাতিল হয়েছে", summary: "এই অর্ডারটি আর প্রক্রিয়া করা হবে না। প্রয়োজনে নতুন করে অর্ডার করুন।", canRetryPayment: false };
  }
  if (demo || paymentMethod === "cod") {
    return { tone: "success", heading: "আপনার অর্ডার গ্রহণ করা হয়েছে", summary: "পণ্য হাতে পেয়ে মূল্য পরিশোধ করুন।", canRetryPayment: false };
  }
  const awaitingPayment = orderStatus === "pending";
  switch (payment) {
    case "paid":
      return { tone: "success", heading: "পেমেন্ট সম্পন্ন, অর্ডার নিশ্চিত হয়েছে", summary: "আমরা শিগগিরই আপনার অর্ডার প্রস্তুত করা শুরু করব।", canRetryPayment: false };
    case "failed":
      return {
        tone: "problem",
        heading: "পেমেন্ট সম্পন্ন হয়নি",
        summary: awaitingPayment ? "আপনার অর্ডার সংরক্ষিত আছে। আবার পেমেন্ট করে অর্ডারটি নিশ্চিত করুন।" : "পেমেন্ট ব্যর্থ হয়েছে। সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।",
        canRetryPayment: awaitingPayment,
      };
    case "cancelled":
      return {
        tone: "problem",
        heading: "পেমেন্ট বাতিল হয়েছে",
        summary: awaitingPayment ? "আপনার অর্ডার সংরক্ষিত আছে। চাইলে আবার পেমেন্ট করতে পারেন।" : "পেমেন্টটি বাতিল করা হয়েছে।",
        canRetryPayment: awaitingPayment,
      };
    case "refunded":
    case "partially_refunded":
      return { tone: "waiting", heading: "টাকা ফেরত দেওয়া হয়েছে", summary: "ফেরতের বিস্তারিত অর্ডারের বিবরণে দেখুন।", canRetryPayment: false };
    default:
      // pending, authorized or not read yet: the order exists, payment confirmation is still on its way.
      return { tone: "waiting", heading: "অর্ডার গ্রহণ করা হয়েছে, পেমেন্ট যাচাই করা হচ্ছে", summary: "পেমেন্ট নিশ্চিত হলে এই পাতা নিজেই হালনাগাদ হবে।", canRetryPayment: false };
  }
}
