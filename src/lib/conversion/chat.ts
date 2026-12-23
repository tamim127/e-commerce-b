import type { ChatSettings } from "@/lib/api/features-a12";

/** Floating chat channels (Features v2 #3). Only configured channels are returned; none = no button at all. */
export type ChatChannelId = "messenger" | "whatsapp" | "phone";

export interface ChatChannel {
  id: ChatChannelId;
  label: string;
  href: string;
  /** Open in a new tab (web chat); calls stay in the page. */
  external: boolean;
}

export const WHATSAPP_GREETING = "আসসালামু আলাইকুম, ক্রয়বেলা থেকে একটি পণ্য সম্পর্কে জানতে চাই।";

export function chatChannels(chat: ChatSettings, pageUrl?: string): ChatChannel[] {
  const channels: ChatChannel[] = [];
  if (chat.messengerUrl) {
    channels.push({ id: "messenger", label: "মেসেঞ্জারে চ্যাট", href: chat.messengerUrl, external: true });
  }
  if (chat.whatsappNumber) {
    const message = pageUrl ? `${WHATSAPP_GREETING}\n${pageUrl}` : WHATSAPP_GREETING;
    channels.push({
      id: "whatsapp",
      label: "হোয়াটসঅ্যাপে চ্যাট",
      href: `https://wa.me/${chat.whatsappNumber}?text=${encodeURIComponent(message)}`,
      external: true,
    });
  }
  if (chat.phone) {
    channels.push({ id: "phone", label: "কল করুন", href: `tel:${chat.phone}`, external: false });
  }
  return channels;
}

/** Pages with their own bottom bar or a focused task: the chat button is not shown there. */
const CHAT_HIDDEN_PREFIXES = ["/checkout", "/login", "/register", "/forgot-password", "/reset-password", "/verify-email"];

export function isChatVisibleOn(pathname: string): boolean {
  return !CHAT_HIDDEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
