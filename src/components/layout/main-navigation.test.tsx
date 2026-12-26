// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MegaCategory } from "@/lib/mega-menu";
import { MainNavigation } from "./main-navigation";

const nav = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

const categories: MegaCategory[] = [
  { id: "c1", slug: "fashion", name: "ফ্যাশন", nameEn: "Fashion", count: 3, subcategories: [], products: [] },
  { id: "c2", slug: "electronics", name: "ইলেকট্রনিকস", nameEn: "Electronics", count: 2, subcategories: [], products: [] },
];

const barLink = (name: string) => screen.getAllByRole("link", { name }).find((a) => !a.closest("#mega-panel"))!;
const panel = () => document.getElementById("mega-panel");
const hover = (el: Element) => {
  fireEvent.mouseEnter(el);
  act(() => vi.advanceTimersByTime(150));
};

describe("MainNavigation mega menu (FS-007)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    nav.pathname = "/";
  });
  afterEach(() => vi.useRealTimers());

  it("opens on hover and closes on Escape", () => {
    render(<MainNavigation categories={categories} />);
    hover(barLink("ফ্যাশন"));
    expect(panel()).not.toBeNull();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(panel()).toBeNull();
  });

  it("closes when a bar link is clicked and does not re-open until the pointer moves", () => {
    render(<MainNavigation categories={categories} />);
    const link = barLink("ফ্যাশন");
    hover(link);
    expect(panel()).not.toBeNull();
    fireEvent.click(link);
    expect(panel()).toBeNull();
    hover(link);
    expect(panel()).toBeNull();
    fireEvent.mouseMove(link);
    act(() => vi.advanceTimersByTime(150));
    expect(panel()).not.toBeNull();
  });

  it("closes on a route change and cancels a pending open", () => {
    const { rerender } = render(<MainNavigation categories={categories} />);
    hover(barLink("ফ্যাশন"));
    expect(panel()).not.toBeNull();
    nav.pathname = "/category/fashion";
    rerender(<MainNavigation categories={categories} />);
    expect(panel()).toBeNull();
    // Pointer resting on the bar after the navigation: no re-open without movement.
    hover(barLink("ইলেকট্রনিকস"));
    expect(panel()).toBeNull();
  });

  it("keeps keyboard access: focusing a bar link with the keyboard opens the panel for it", () => {
    render(<MainNavigation categories={categories} />);
    const link = barLink("ইলেকট্রনিকস");
    vi.spyOn(link, "matches").mockImplementation((selector: string) => selector === ":focus-visible");
    fireEvent.focus(link);
    expect(panel()).not.toBeNull();
    expect(screen.getByRole("heading", { name: "ইলেকট্রনিকস" })).toBeTruthy();
  });

  it("does not open from the focus a mouse click gives the link", () => {
    render(<MainNavigation categories={categories} />);
    const link = barLink("ফ্যাশন");
    vi.spyOn(link, "matches").mockReturnValue(false);
    fireEvent.focus(link);
    expect(panel()).toBeNull();
  });
});
