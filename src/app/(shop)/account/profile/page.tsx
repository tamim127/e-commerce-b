import type { Metadata } from "next";
import { ChangePasswordForm, SessionsList } from "@/components/account/account-security";
import { ProfileForm } from "@/components/account/profile-form";
import { IS_DEMO } from "@/config/app-mode";

export const metadata: Metadata = { title: "প্রোফাইল", description: "আপনার নাম, ইমেইল ও মোবাইল নম্বর দেখুন এবং হালনাগাদ করুন।" };

export default function ProfilePage() {
  if (IS_DEMO) return <ProfileForm />;
  // Production: the real account also manages its password and signed-in devices.
  return (
    <div className="space-y-12">
      <ProfileForm />
      <ChangePasswordForm />
      <SessionsList />
    </div>
  );
}

// Account data comes from the browser session (client-side render after the session check).
export const instant = false;
