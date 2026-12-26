"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * While a modal is open, mark every other child of <body> `inert`.
 * Dialog libraries hide the page from screen readers (`aria-hidden`) but those elements stay focusable,
 * so Tab can still reach the skip link behind the modal. `inert` removes them from the tab order and from clicks.
 * Call it where the open state is known (the Dialog/Sheet roots); inert is removed in the layout phase of the
 * commit that closes the modal, before the dialog library returns focus to the trigger.
 */
export function useInertBackground(open: boolean) {
  const marked = useRef<Element[]>([]);

  useEffect(() => {
    if (!open) return;
    // The popup is portalled into <body> on the next frame, so mark after it exists.
    const frame = requestAnimationFrame(() => {
      for (const el of Array.from(document.body.children)) {
        if (el.matches("script, style, link") || el.hasAttribute("inert") || el.matches('[role="dialog"]') || el.querySelector('[role="dialog"]')) continue;
        el.setAttribute("inert", "");
        marked.current.push(el);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useLayoutEffect(() => {
    const elements = marked;
    return () => {
      elements.current.forEach((el) => el.removeAttribute("inert"));
      elements.current = [];
    };
  }, [open]);
}
