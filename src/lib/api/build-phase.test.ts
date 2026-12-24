/**
 * Regression (live incident 2026-12-24, /wishlist and /cart error boundary, React #441): the Docker image is built with
 * no API reachable. A "use cache" read that failed during the build prerender was stored, as an errored entry, in the
 * page's Resume Data Cache, so every visitor replayed the build-time failure. Pages must never read the API while
 * `next build` prerenders them: the section must become a dynamic hole BEFORE any API call.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const connection = vi.fn<() => Promise<void>>();
const apiFetch = vi.fn<(path: string) => Promise<unknown>>();

vi.mock("next/server", () => ({ connection: () => connection() }));
vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("./client", () => ({ apiFetch: (path: string) => apiFetch(path) }));

const never = () => new Promise<void>(() => {});
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

async function load() {
  vi.resetModules();
  return {
    catalog: await import("./catalog"),
    a13: await import("./features-a13"),
    content: await import("@/services/content.service"),
  };
}

describe("API reads during `next build`", () => {
  beforeEach(() => {
    vi.stubEnv("API_INTERNAL_URL", "http://api.invalid:4000");
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "production");
    connection.mockReset();
    apiFetch.mockReset();
    apiFetch.mockRejectedValue(new Error("fetch failed (ECONNREFUSED)"));
  });
  afterEach(() => vi.unstubAllEnvs());

  it("defers every page section before calling the API (no failed read can be baked into the page)", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    connection.mockImplementation(never); // what connection() does inside a prerender
    const { catalog, a13, content } = await load();

    const reads = [
      catalog.listProducts(),
      catalog.getProduct("x"),
      catalog.listCategories(),
      catalog.getActiveCampaigns(),
      catalog.getSiteContent(),
      a13.getTodayDeal(),
      a13.getBoughtTogether("x"),
      content.getSiteInfo(),
    ];
    const outcomes = reads.map((read) => {
      const state = { settled: false };
      read.then(() => (state.settled = true), () => (state.settled = true));
      return state;
    });
    await settle();

    expect(apiFetch).not.toHaveBeenCalled();
    expect(outcomes.every((o) => !o.settled)).toBe(true); // dynamic holes, rendered per request
  });

  it("outside a render at build time (generateStaticParams) it still reads, and the caller handles the failure", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    connection.mockRejectedValue(new Error("connection() inside build-time generator"));
    const { catalog } = await load();
    await expect(catalog.listCategories()).rejects.toThrow("ECONNREFUSED");
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it("at runtime reads the API directly and never waits for connection()", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-server");
    apiFetch.mockResolvedValue([]);
    const { catalog } = await load();
    await expect(catalog.listCategories()).resolves.toEqual([]);
    expect(connection).not.toHaveBeenCalled();
  });
});
