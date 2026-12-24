"use client";

import { useEffect } from "react";
import { fireConfetti } from "./motion";

/**
 * Fires one confetti burst when it mounts (e.g. on a confirmed order). Renders nothing; skipped with reduced motion.
 * With `onceKey` the burst runs only once per browser tab session for that key (a reload does not repeat it).
 */
export function ConfettiBurst({ pieces, onceKey }: { pieces?: number; onceKey?: string }) {
  useEffect(() => {
    const key = onceKey ? `kb-confetti:${onceKey}` : null;
    const seen = () => {
      try {
        return key !== null && sessionStorage.getItem(key) !== null;
      } catch {
        return false;
      }
    };
    if (seen()) return;
    // Wait one frame so the success content paints first; mark as shown only when it actually fires.
    const id = window.requestAnimationFrame(() => {
      try {
        if (key) sessionStorage.setItem(key, "1");
      } catch {
        // storage blocked: celebrate anyway
      }
      fireConfetti(pieces);
    });
    return () => window.cancelAnimationFrame(id);
  }, [pieces, onceKey]);
  return null;
}
