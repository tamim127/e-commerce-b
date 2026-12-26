import type { Metadata } from "next";

/** Admin area: own chrome (no shop header/footer) and never indexed. Session checks live in (panel)/layout.tsx. */
export const metadata: Metadata = {
  title: { default: "অ্যাডমিন", template: "%s | অ্যাডমিন" },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return <div className="flex min-h-dvh flex-col bg-ink-50">{children}</div>;
}
