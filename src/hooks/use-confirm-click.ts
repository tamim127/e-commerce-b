"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Two-step confirmation for destructive buttons: the first click arms the button
 * (the caller shows a confirm label), a second click within `windowMs` runs `action`.
 */
export function useConfirmClick(action: () => void, windowMs = 4000) {
  const [armed, setArmed] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onClick = useCallback(() => {
    if (armed) {
      window.clearTimeout(timer.current);
      setArmed(false);
      action();
      return;
    }
    setArmed(true);
    timer.current = window.setTimeout(() => setArmed(false), windowMs);
  }, [action, armed, windowMs]);

  return { armed, onClick };
}
