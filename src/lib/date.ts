const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const toBn = (value: string | number) => String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)]);

/** Bangladesh wall-clock parts of an instant. */
function dhakaParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", hour: "numeric", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { hour: value("hour") % 24, minute: value("minute") };
}

/** Part of the day in Bangla (no Latin AM/PM). */
function dayPart(hour: number): string {
  if (hour < 4) return "রাত";
  if (hour < 12) return "সকাল";
  if (hour < 15) return "দুপুর";
  if (hour < 18) return "বিকাল";
  if (hour < 20) return "সন্ধ্যা";
  return "রাত";
}

/** Date and time in Bangla, Bangladesh time zone: "২২ ডিসেম্বর ২০২৬, বিকাল ৪:৫৮". */
export function formatDateBn(iso: string): string {
  const date = new Date(iso).toLocaleDateString("bn-BD", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Dhaka" });
  const { hour, minute } = dhakaParts(iso);
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${date}, ${dayPart(hour)} ${toBn(hour12)}:${toBn(String(minute).padStart(2, "0"))}`;
}

export function formatDayBn(iso: string): string {
  return new Date(iso).toLocaleDateString("bn-BD", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Dhaka" });
}
