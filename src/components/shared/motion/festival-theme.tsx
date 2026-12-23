"use client";

import { useEffect } from "react";

export const FESTIVAL_THEMES = ["none", "eid", "boishakh", "victory", "winter"] as const;
export type FestivalTheme = (typeof FESTIVAL_THEMES)[number];

/** Attribute on <html> that selects the festival colour tokens in globals.css. */
export const FESTIVAL_ATTRIBUTE = "data-festival";

/**
 * Sets `<html data-festival="...">` from the site setting (A12 renders it with the value from getSiteInfo()).
 * Colours only: the tokens change accent colours and a decorative header strip, never layout, so switching after
 * hydration causes no layout shift. "none" (or an unknown value) removes the attribute.
 */
export function FestivalThemeAttribute({ theme }: { theme: FestivalTheme | string | null | undefined }) {
  useEffect(() => {
    const root = document.documentElement;
    const value = FESTIVAL_THEMES.includes(theme as FestivalTheme) && theme !== "none" ? (theme as FestivalTheme) : null;
    if (value) root.setAttribute(FESTIVAL_ATTRIBUTE, value);
    else root.removeAttribute(FESTIVAL_ATTRIBUTE);
    return () => root.removeAttribute(FESTIVAL_ATTRIBUTE);
  }, [theme]);
  return null;
}
