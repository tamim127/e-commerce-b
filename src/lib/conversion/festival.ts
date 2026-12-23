import type { FestivalTheme } from "@/lib/api/features-a12";

/**
 * Festival theme (Features v2 #8). Light decoration only: a hanging bunting along the top edge, a greeting chip
 * and scoped accent colours for Agent 12's own components. Site-wide colour tokens are Agent 07's
 * (`html[data-festival=...]` in globals.css, requested in DECISION_LOG).
 */
export interface FestivalStyle {
  theme: Exclude<FestivalTheme, "none">;
  greeting: string;
  /** Pennant colours, repeated along the bunting. */
  pennants: readonly string[];
  /** Accent for chips and progress fills; contrast >= 4.5:1 with white text. */
  accent: string;
  accentSoft: string;
  /** Small motif drawn on alternate pennants. */
  motif: "moon" | "sun" | "star" | "snow";
}

export const FESTIVALS: Record<FestivalStyle["theme"], FestivalStyle> = {
  eid: { theme: "eid", greeting: "ঈদ মোবারক", pennants: ["#0c7d58", "#c99a2e", "#074e38", "#e9c46a"], accent: "#096447", accentSoft: "#fdf6e3", motif: "moon" },
  boishakh: { theme: "boishakh", greeting: "শুভ নববর্ষ", pennants: ["#c0262d", "#ffffff", "#e8651c", "#ffffff"], accent: "#b42318", accentSoft: "#fff1ee", motif: "sun" },
  victory: { theme: "victory", greeting: "মহান বিজয় দিবসের শুভেচ্ছা", pennants: ["#006a4e", "#f42a41", "#006a4e", "#ffffff"], accent: "#006a4e", accentSoft: "#ecf8f3", motif: "star" },
  winter: { theme: "winter", greeting: "শীতের উষ্ণ শুভেচ্ছা", pennants: ["#1e5aa8", "#d9ecff", "#3b82c4", "#ffffff"], accent: "#1e4f8f", accentSoft: "#eef6ff", motif: "snow" },
};

export function festivalStyle(theme: FestivalTheme): FestivalStyle | null {
  return theme === "none" ? null : FESTIVALS[theme];
}
