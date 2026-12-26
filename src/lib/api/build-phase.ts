import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";

/** True only inside `next build` (static generation workers included). */
export function isProductionBuild(): boolean {
  return process.env.NEXT_PHASE === "phase-production-build";
}

/**
 * Never read the API while `next build` prerenders a page.
 *
 * Why: the production image is built with no API reachable (by design). With Cache Components, a `"use cache"` read
 * that fails during a prerender is stored in the page's Resume Data Cache as an ERRORED entry, and that cache ships
 * with the build. Every request that resumed the page then replayed the build-time failure ("An error occurred in the
 * Server Components render"; React #441 in the browser; error boundary on /wishlist, /cart, ...) instead of reading
 * the API, until the page was regenerated. A section that was deferred before any read has no entry at all, so at
 * request time it reads the API normally.
 *
 * In a prerender `connection()` never resolves: the calling section becomes a dynamic hole (rendered per request).
 * Outside a render (generateStaticParams, build-time generators) `connection()` throws; the caller then reads as
 * usual and handles its own failure (those results are not part of a page's Resume Data Cache).
 */
export async function deferApiReadDuringBuild(): Promise<void> {
  if (!isProductionBuild()) return;
  try {
    await connection();
  } catch (error) {
    unstable_rethrow(error); // prerender aborted: keep the hole
  }
}
