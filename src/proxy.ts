import { NextResponse, type NextRequest } from "next/server";
import { IS_DEMO } from "@/config/app-mode";
import { CATEGORIES } from "@/data/categories";
import { apiFetch } from "@/lib/api/client";
import type { CategoryDto } from "@/lib/api/dto";
import { flattenCategories, mapSlugList } from "@/lib/api/mappers";

/*
 * Proxy responsibilities:
 * 1. Reject malformed percent-encoding (e.g. /category/%ZZ) with a clean 400 instead of an unhandled 500.
 * 2. Answer unknown /category/<slug> and /product/<slug> URLs with a real HTTP 404.
 *    With Cache Components the prerendered shell is streamed first with status 200 (Next then adds noindex);
 *    checking the slug here, before streaming starts, is the documented way to return a true 404.
 *    Slug lists: demo = bundled categories + /api/product-slugs; production = the API (`GET /products/slugs`,
 *    `GET /categories`). Every lookup fails OPEN: if a list cannot be loaded the page itself decides.
 * 3. Never touches /admin (the admin dashboard has its own auth handling) or the API rewrites.
 */

const DEMO_CATEGORY_SLUGS = new Set(CATEGORIES.map((c) => c.slug));
const SLUG_TTL_MS = 5 * 60 * 1000;

type SlugCache = { set: Set<string>; at: number } | null;
let productSlugs: SlugCache = null;
let categorySlugs: SlugCache = null;

async function cached(current: SlugCache, load: () => Promise<string[]>, store: (next: SlugCache) => void): Promise<Set<string> | null> {
  if (current && Date.now() - current.at < SLUG_TTL_MS) return current.set;
  try {
    const next = { set: new Set(await load()), at: Date.now() };
    store(next);
    return next.set;
  } catch {
    return current?.set ?? null;
  }
}

const productionMode = () => !IS_DEMO && Boolean(process.env.API_INTERNAL_URL?.trim());

/** Known product slugs, cached in memory. Returns null when the list cannot be loaded (fail open). */
function loadProductSlugs(origin: string): Promise<Set<string> | null> {
  return cached(
    productSlugs,
    async () => {
      if (productionMode()) return mapSlugList(await apiFetch<unknown>("/products/slugs", { timeoutMs: 2500, internalCaller: true }));
      if (!IS_DEMO) throw new Error("no backend configured"); // production without API: fail open
      const response = await fetch(`${origin}/api/product-slugs`, { signal: AbortSignal.timeout(2500) });
      if (!response.ok) throw new Error(`product-slugs ${response.status}`);
      return (await response.json()) as string[];
    },
    (next) => (productSlugs = next),
  );
}

async function loadCategorySlugs(): Promise<Set<string> | null> {
  if (IS_DEMO) return DEMO_CATEGORY_SLUGS;
  if (!productionMode()) return null;
  return cached(
    categorySlugs,
    async () => {
      const data = await apiFetch<CategoryDto[] | { items: CategoryDto[] }>("/categories", { timeoutMs: 2500, internalCaller: true });
      return flattenCategories(Array.isArray(data) ? data : data?.items).map((c) => c.slug);
    },
    (next) => (categorySlugs = next),
  );
}

const notFound = (request: NextRequest) => NextResponse.rewrite(new URL("/__not-found", request.url), { status: 404 });

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) return NextResponse.next();

  let decoded: string;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return new NextResponse("Bad Request", { status: 400, headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  const match = decoded.match(/^\/(category|product)\/([^/]+)\/?$/);
  if (match) {
    const [, kind, slug] = match;
    const known = kind === "category" ? await loadCategorySlugs() : await loadProductSlugs(request.nextUrl.origin);
    if (known && !known.has(slug)) return notFound(request);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/|media/|favicon.ico|icon.png|apple-icon.png).*)"],
};
