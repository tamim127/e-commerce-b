"use client";

import { FlipCountdown } from "@/components/shared/flip-countdown";
import { useFlashSaleEnded } from "@/components/home/flash-sale-gate";
import { useLocale } from "@/lib/i18n/use-locale";

/**
 * Today's deal countdown (#14): A07's flip countdown on a real end time. When it reaches zero the surrounding
 * FlashSaleGate hides the deal section (no stale "ended" banner stays on the page).
 */
export function DealCountdown({ endsAt, className }: { endsAt: string; className?: string }) {
  const { pick } = useLocale();
  const onEnded = useFlashSaleEnded();
  return <FlipCountdown endsAt={endsAt} label={pick("ডিল শেষ হতে বাকি", "Deal ends in")} showDays="auto" size="md" tone="light" onExpire={onEnded} className={className} />;
}
