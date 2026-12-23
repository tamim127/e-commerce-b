"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/monitoring";

/** Last-resort boundary: replaces the root layout when it fails, so it carries its own <html>. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    reportError(error, { boundary: "global" });
  }, [error]);

  return (
    <html lang="bn">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "flex", minHeight: "100vh", alignItems: "center", justifyContent: "center", margin: 0, padding: "1rem", textAlign: "center" }}>
        <div role="alert">
          <h1 style={{ fontSize: "1.5rem" }}>কিছু একটা সমস্যা হয়েছে</h1>
          <p>সাইটটি লোড করা যায়নি। আবার চেষ্টা করুন।</p>
          <button type="button" onClick={() => retry()} style={{ marginTop: "1rem", padding: "0.75rem 1.5rem", borderRadius: "0.5rem", border: 0, background: "#0f766e", color: "#fff", fontSize: "1rem" }}>
            আবার চেষ্টা করুন
          </button>
        </div>
      </body>
    </html>
  );
}
