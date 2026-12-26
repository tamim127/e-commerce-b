"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

// The validation library only loads when the form is about to be seen, so it stays out of the first-load bundle.
const NewsletterFormBody = dynamic(() => import("./newsletter-form").then((m) => m.NewsletterFormBody), {
  ssr: false,
  loading: () => <div className="h-11" aria-hidden />,
});

/** Mounts the newsletter form when it nears the viewport. */
export function LazyNewsletterForm() {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setVisible(true), 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "600px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="min-h-11 w-full md:max-w-md">
      {visible ? <NewsletterFormBody /> : null}
    </div>
  );
}
