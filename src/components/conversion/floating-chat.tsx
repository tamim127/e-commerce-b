"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, MessageSquare, Phone, X } from "lucide-react";
import { useIsHydrated } from "@/hooks/use-hydrated";
import { chatChannels, isChatVisibleOn, type ChatChannel, type ChatChannelId } from "@/lib/conversion/chat";
import { cn } from "@/lib/utils";
import { useLocale } from "@/lib/i18n/use-locale";
import { useBottomBarStore } from "./bottom-bar-store";
import { useFeatureSettings } from "./use-feature-settings";
import { MOBILE_TAB_BAR_HIDDEN_ON } from "@/components/layout/mobile-tab-bar";

const ICONS: Record<ChatChannelId, React.ComponentType<{ className?: string }>> = {
  messenger: MessageSquare,
  whatsapp: MessageCircle,
  phone: Phone,
};

const CHAT_LABEL_EN: Record<ChatChannelId, string> = {
  messenger: "Chat on Messenger",
  whatsapp: "Chat on WhatsApp",
  phone: "Call us",
};

/**
 * Floating chat button (Features v2 #3). Shows only the channels the owner configured: no channel = no button.
 * One channel opens directly; several open a small menu (Esc and outside click close it, focus returns to the button).
 * Sits above the mobile tab bar and the sticky buy bar, so it never covers them.
 */
export function FloatingChat() {
  const pathname = usePathname();
  const hydrated = useIsHydrated();
  const { settings, ready } = useFeatureSettings();
  const buyBarVisible = useBottomBarStore((s) => s.buyBarVisible);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const { pick } = useLocale();

  const channels = hydrated && ready ? chatChannels(settings.chat, hydrated ? `${window.location.origin}${pathname}` : undefined) : [];
  const visible = channels.length > 0 && isChatVisibleOn(pathname);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onPointer(event: PointerEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (!visible) return null;

  const tabBarShown = !MOBILE_TAB_BAR_HIDDEN_ON.some((prefix) => pathname.startsWith(prefix));
  // Mobile: clear the tab bar (h-16 + safe area) or the sticky buy bar; desktop: only the buy bar matters.
  const lift = buyBarVisible ? "bottom-24" : tabBarShown ? "bottom-24 md:bottom-6" : "bottom-6";

  if (channels.length === 1) {
    return <ChannelLink channel={channels[0]} className={lift} />;
  }

  return (
    <div ref={wrapRef} data-testid="floating-chat" className={cn("fixed right-4 z-40 flex flex-col items-end gap-2 transition-[bottom] duration-300 motion-reduce:transition-none", lift)}>
      {open ? (
        <ul id={menuId} aria-label={pick("চ্যাটের মাধ্যম", "Chat options")} className="flex flex-col items-end gap-2 motion-safe:animate-[kb-chat-in_180ms_ease-out]">
          {channels.map((channel) => (
            <li key={channel.id}>
              <ChannelLink channel={channel} inline onPick={() => setOpen(false)} />
            </li>
          ))}
        </ul>
      ) : null}
      <button
        ref={buttonRef}
        type="button"
        data-testid="floating-chat-toggle"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={open ? pick("চ্যাট বন্ধ করুন", "Close chat") : pick("চ্যাট খুলুন", "Open chat")}
        onClick={() => setOpen((value) => !value)}
        className="flex size-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-float ring-4 ring-white/80 transition hover:bg-brand-700 active:scale-95"
      >
        {open ? <X className="size-6" aria-hidden /> : <MessageCircle className="size-6" aria-hidden />}
      </button>
      <style>{`@keyframes kb-chat-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}`}</style>
    </div>
  );
}

function ChannelLink({ channel, className, inline = false, onPick }: { channel: ChatChannel; className?: string; inline?: boolean; onPick?: () => void }) {
  const Icon = ICONS[channel.id];
  const { pick } = useLocale();
  const label = pick(channel.label, CHAT_LABEL_EN[channel.id] ?? channel.label);
  const body = (
    <>
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className="whitespace-nowrap">{label}</span>
    </>
  );
  const common = "flex min-h-11 items-center gap-2.5 rounded-full px-4 text-sm font-semibold shadow-float transition active:scale-95";
  if (inline) {
    return (
      <Link
        prefetch={false}
        href={channel.href}
        target={channel.external ? "_blank" : undefined}
        rel={channel.external ? "noopener noreferrer" : undefined}
        onClick={onPick}
        className={cn(common, "bg-white text-ink-900 ring-1 ring-ink-200 hover:bg-brand-50")}
      >
        {body}
      </Link>
    );
  }
  return (
    <Link
      prefetch={false}
      href={channel.href}
      target={channel.external ? "_blank" : undefined}
      rel={channel.external ? "noopener noreferrer" : undefined}
      aria-label={label}
      data-testid="floating-chat"
      className={cn("fixed right-4 z-40 flex size-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-float ring-4 ring-white/80 transition hover:bg-brand-700 active:scale-95", className)}
    >
      <Icon className="size-6" aria-hidden />
    </Link>
  );
}
