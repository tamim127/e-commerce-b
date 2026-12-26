import { IS_DEMO } from "@/config/app-mode";

/**
 * Flash-sale window. Configure with NEXT_PUBLIC_FLASH_SALE_START / NEXT_PUBLIC_FLASH_SALE_END (ISO 8601 with offset).
 * The section is hidden whenever the window is missing, invalid, not started or over: an ended campaign is never extended.
 * Demo mode ships a sample window so the section can be previewed; production has none until the owner configures one.
 */
export const FLASH_SALE = {
  startsAt: process.env.NEXT_PUBLIC_FLASH_SALE_START ?? (IS_DEMO ? "2026-12-01T00:00:00+06:00" : undefined),
  endsAt: process.env.NEXT_PUBLIC_FLASH_SALE_END ?? (IS_DEMO ? "2026-12-31T23:59:59+06:00" : undefined),
} as const;
