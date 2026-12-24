"use client";

import { FlipCountdown } from "@/components/shared/flip-countdown";
import { useFlashSaleEnded } from "@/components/home/flash-sale-gate";

/**
 * Today's deal countdown (#14): A07's flip countdown on a real end time. When it reaches zero the surrounding
 * FlashSaleGate hides the deal section (no stale "ended" banner stays on the page).
 */
export function DealCountdown({ endsAt, className }: { endsAt: string; className?: string }) {
  const onEnded = useFlashSaleEnded();
  return <FlipCountdown endsAt={endsAt} label="ডিল শেষ হতে বাকি" showDays="auto" size="md" tone="light" onExpire={onEnded} className={className} />;
}
