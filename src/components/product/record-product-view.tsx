"use client";

import { useEffect } from "react";
import { useRecentlyViewedStore } from "@/stores/recently-viewed-store";

/** Logs this product as viewed in localStorage. Renders nothing. */
export function RecordProductView({ slug }: { slug: string }) {
  const record = useRecentlyViewedStore((s) => s.record);
  useEffect(() => {
    record(slug);
  }, [record, slug]);
  return null;
}
