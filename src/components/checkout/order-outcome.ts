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
 * (never from the provider's return URL). `payment` undefined = not read yet. `locale` picks the wording (Bengali default).
 */
export function orderOutcome(input: {
  paymentMethod: string;
  orderStatus: OrderStatus;
  payment?: PaymentStatus;
  demo?: boolean;
  locale?: "bn" | "en";
}): OrderOutcome {
  const { paymentMethod, orderStatus, payment, demo, locale = "bn" } = input;
  const t = (bn: string, en: string) => (locale === "en" ? en : bn);
  if (orderStatus === "cancelled") {
    return {
      tone: "problem",
      heading: t("অর্ডারটি বাতিল হয়েছে", "This order was cancelled"),
      summary: t("এই অর্ডারটি আর প্রক্রিয়া করা হবে না। প্রয়োজনে নতুন করে অর্ডার করুন।", "This order will not be processed any further. You can place a new order if you need one."),
      canRetryPayment: false,
    };
  }
  if (demo || paymentMethod === "cod") {
    return {
      tone: "success",
      heading: t("আপনার অর্ডার গ্রহণ করা হয়েছে", "We have received your order"),
      summary: t("পণ্য হাতে পেয়ে মূল্য পরিশোধ করুন।", "Pay for your items when they are delivered."),
      canRetryPayment: false,
    };
  }
  const awaitingPayment = orderStatus === "pending";
  // bKash / Nagad / Rocket "send money": the customer already paid; staff check the TrxID before the order is confirmed.
  if (["bkash", "nagad", "rocket"].includes(paymentMethod) && payment !== "paid" && payment !== "refunded" && payment !== "partially_refunded") {
    if (payment === "failed" || payment === "cancelled") {
      return {
        tone: "problem",
        heading: t("পেমেন্ট যাচাই করা যায়নি", "We could not verify the payment"),
        summary: t("আপনার অর্ডার সংরক্ষিত আছে। নিচে সঠিক নম্বর ও TrxID দিয়ে আবার পাঠান।", "Your order is saved. Send your number and the correct TrxID again below."),
        canRetryPayment: false,
      };
    }
    return {
      tone: "waiting",
      heading: t("পেমেন্টের তথ্য পাঠানো হয়েছে, যাচাই চলছে", "Payment details received, we are checking them"),
      summary: t("আমরা আপনার TrxID মিলিয়ে দেখছি। যাচাই হলেই অর্ডার নিশ্চিত হবে।", "We are checking your TrxID. Your order is confirmed as soon as it is verified."),
      canRetryPayment: false,
    };
  }
  switch (payment) {
    case "paid":
      return {
        tone: "success",
        heading: t("পেমেন্ট সম্পন্ন, অর্ডার নিশ্চিত হয়েছে", "Payment complete, your order is confirmed"),
        summary: t("আমরা শিগগিরই আপনার অর্ডার প্রস্তুত করা শুরু করব।", "We will start preparing your order shortly."),
        canRetryPayment: false,
      };
    case "failed":
      return {
        tone: "problem",
        heading: t("পেমেন্ট সম্পন্ন হয়নি", "Payment was not completed"),
        summary: awaitingPayment
          ? t("আপনার অর্ডার সংরক্ষিত আছে। আবার পেমেন্ট করে অর্ডারটি নিশ্চিত করুন।", "Your order is saved. Pay again to confirm it.")
          : t("পেমেন্ট ব্যর্থ হয়েছে। সহায়তার জন্য আমাদের সাথে যোগাযোগ করুন।", "The payment failed. Contact us for help."),
        canRetryPayment: awaitingPayment,
      };
    case "cancelled":
      return {
        tone: "problem",
        heading: t("পেমেন্ট বাতিল হয়েছে", "Payment was cancelled"),
        summary: awaitingPayment
          ? t("আপনার অর্ডার সংরক্ষিত আছে। চাইলে আবার পেমেন্ট করতে পারেন।", "Your order is saved. You can pay again if you wish.")
          : t("পেমেন্টটি বাতিল করা হয়েছে।", "The payment has been cancelled."),
        canRetryPayment: awaitingPayment,
      };
    case "refunded":
    case "partially_refunded":
      return {
        tone: "waiting",
        heading: t("টাকা ফেরত দেওয়া হয়েছে", "Your money has been refunded"),
        summary: t("ফেরতের বিস্তারিত অর্ডারের বিবরণে দেখুন।", "See the order details for refund information."),
        canRetryPayment: false,
      };
    default:
      // pending, authorized or not read yet: the order exists, payment confirmation is still on its way.
      return {
        tone: "waiting",
        heading: t("অর্ডার গ্রহণ করা হয়েছে, পেমেন্ট যাচাই করা হচ্ছে", "Order received, checking your payment"),
        summary: t("পেমেন্ট নিশ্চিত হলে এই পাতা নিজেই হালনাগাদ হবে।", "This page will update by itself once the payment is confirmed."),
        canRetryPayment: false,
      };
  }
}
