import { isValidElement, Suspense, type ReactElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/services/catalog.service", () => ({
  getTopCategories: vi.fn(async () => [{ id: "c1", slug: "fashion", name: "ফ্যাশন", parentId: null }]),
  getAllCategories: vi.fn(async () => [{ id: "c2", slug: "shoes", name: "জুতা", parentId: "c1" }]),
}));
vi.mock("@/lib/mega-menu", () => ({ getMegaMenuData: vi.fn(async () => []) }));

const { SiteHeader } = await import("./site-header");
const { MobileNavigation } = await import("./mobile-navigation");
const { default: ShopLayout } = await import("@/app/(shop)/layout");

type El = ReactElement<{ children?: ReactNode; categories?: unknown }>;
function findAll(node: ReactNode, match: (el: El) => boolean, insideSuspense = false, out: { el: El; insideSuspense: boolean }[] = []) {
  if (Array.isArray(node)) node.forEach((n) => findAll(n, match, insideSuspense, out));
  else if (isValidElement(node)) {
    const el = node as El;
    if (match(el)) out.push({ el, insideSuspense });
    findAll(el.props.children, match, insideSuspense || el.type === Suspense, out);
  }
  return out;
}

// React reveals a streamed Suspense boundary no earlier than 300 ms after the first paint, so the header (logo, search,
// menu button) must be part of the static shell, not behind a boundary (BUG-059 investigation, A07).
describe("SiteHeader is part of the first paint", () => {
  it("is a synchronous component", () => {
    const element = SiteHeader();
    expect(element).not.toBeInstanceOf(Promise);
    expect(isValidElement(element)).toBe(true);
  });

  it("is not wrapped in a Suspense boundary by the shop layout", () => {
    const tree = ShopLayout({ children: null } as never) as ReactNode;
    const found = findAll(tree, (el) => el.type === SiteHeader);
    expect(found).toHaveLength(1);
    expect(found[0].insideSuspense).toBe(false);
  });

  it("renders the mobile menu button outside any boundary and hands it the category tree as a promise", async () => {
    const found = findAll(SiteHeader(), (el) => el.type === MobileNavigation);
    expect(found).toHaveLength(1);
    expect(found[0].insideSuspense).toBe(false);
    const categories = found[0].el.props.categories as Promise<{ slug: string; children: { slug: string }[] }[]>;
    expect(categories).toBeInstanceOf(Promise);
    await expect(categories).resolves.toEqual([expect.objectContaining({ slug: "fashion", children: [expect.objectContaining({ slug: "shoes" })] })]);
  });
});
