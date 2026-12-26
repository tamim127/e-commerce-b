"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useLocale } from "@/lib/i18n/use-locale";
import { AuthCard } from "./auth-card";
import { LoginForm } from "./login-form";
import { RegisterForm } from "./register-form";
import { ForgotPasswordForm } from "./forgot-password-form";
import { ResetPasswordForm } from "./reset-password-form";
import { VerifyEmailStatus } from "./verify-email-status";
import { NewsletterConfirm } from "@/components/contact/newsletter-confirm";

const LINK = "font-semibold text-brand-700 hover:underline";

/** Page content for the auth routes. Pages keep only their metadata; the visible text follows the chosen language. */
export function LoginView() {
  const { pick } = useLocale();
  return (
    <AuthCard
      title={pick("স্বাগতম, আবার", "Welcome back")}
      subtitle={pick("আপনার অর্ডার ও উইশলিস্ট দেখতে লগইন করুন।", "Sign in to see your orders and wishlist.")}
      footer={<>{pick("নতুন গ্রাহক? ", "New customer? ")}<Link href="/register" className={LINK}>{pick("অ্যাকাউন্ট তৈরি করুন", "Create an account")}</Link></>}
    >
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}

export function RegisterView() {
  const { pick } = useLocale();
  return (
    <AuthCard
      title={pick("অ্যাকাউন্ট তৈরি করুন", "Create an account")}
      subtitle={pick("দ্রুত চেকআউট, অর্ডার ট্র্যাকিং ও বিশেষ অফার পেতে যুক্ত হন।", "Join for faster checkout, order tracking and special offers.")}
      footer={<>{pick("আগে থেকেই অ্যাকাউন্ট আছে? ", "Already have an account? ")}<Link href="/login" className={LINK}>{pick("লগইন করুন", "Sign in")}</Link></>}
    >
      <RegisterForm />
    </AuthCard>
  );
}

export function ForgotPasswordView() {
  const { pick } = useLocale();
  return (
    <AuthCard
      title={pick("পাসওয়ার্ড রিসেট", "Reset password")}
      subtitle={pick("আপনার ইমেইল দিন, আমরা রিসেট করার নির্দেশনা পাঠাব।", "Enter your email and we will send you reset instructions.")}
      footer={<Link href="/login" className={LINK}>{pick("লগইন পাতায় ফিরুন", "Back to sign in")}</Link>}
    >
      <ForgotPasswordForm />
    </AuthCard>
  );
}

export function ResetPasswordView() {
  const { pick } = useLocale();
  return (
    <AuthCard
      title={pick("নতুন পাসওয়ার্ড দিন", "Set a new password")}
      subtitle={pick("আপনার অ্যাকাউন্টের জন্য একটি নতুন পাসওয়ার্ড নির্ধারণ করুন।", "Choose a new password for your account.")}
      footer={<Link href="/login" className={LINK}>{pick("লগইন পাতায় ফিরুন", "Back to sign in")}</Link>}
    >
      <Suspense fallback={null}>
        <ResetPasswordForm />
      </Suspense>
    </AuthCard>
  );
}

export function VerifyEmailView() {
  const { pick } = useLocale();
  return (
    <AuthCard title={pick("ইমেইল যাচাই", "Verify email")} subtitle={pick("আপনার অ্যাকাউন্টের ইমেইল ঠিকানা যাচাই করা হচ্ছে।", "We are verifying the email address on your account.")}>
      <Suspense fallback={null}>
        <VerifyEmailStatus />
      </Suspense>
    </AuthCard>
  );
}

export function NewsletterConfirmView() {
  const { pick } = useLocale();
  return (
    <AuthCard title={pick("নিউজলেটার", "Newsletter")} subtitle={pick("আপনার সাবস্ক্রিপশন নিশ্চিত করা হচ্ছে।", "We are confirming your subscription.")}>
      <Suspense fallback={null}>
        <NewsletterConfirm />
      </Suspense>
    </AuthCard>
  );
}
