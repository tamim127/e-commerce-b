"use client";

import { useEffect } from "react";
import { setPublishedSearchQuery } from "@/stores/search-query";

/** Renders nothing; tells the header search box which term the results page is showing. */
export function SearchQueryPublisher({ query }: { query: string }) {
  useEffect(() => {
    setPublishedSearchQuery(query);
    return () => setPublishedSearchQuery("");
  }, [query]);
  return null;
}
